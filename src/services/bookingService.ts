/**
 * What this file does:
 * Owns the booking lifecycle: request creation, approval, payment capture, cancellation, rejection, and dashboard reads.
 * What calls it:
 * Booking API routes in src/app/api/bookings/**/route.ts and dashboard pages.
 * What it calls:
 * Repositories, pricing logic, payment and cancellation services, authorization guards, and the booking state machine.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Putting overlap checks in the route handler and assuming one availability check is enough under concurrent writes.
 */
import { Prisma } from "@prisma/client";
import type { BookingStatus } from "@prisma/client";
import { startOfDay } from "date-fns";

import { prisma } from "@/lib/db/prisma";
import type { SessionUser } from "@/lib/auth/session";
import {
  requireGuestBookingActor,
  requireOwnershipOrAdmin,
  requireRole,
} from "@/lib/guards/authorization";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/http/errors";
import { calculateBookingPrice } from "@/lib/pricing/pricingEngine";
import { auditRepository } from "@/repositories/auditRepository";
import { bookingRepository } from "@/repositories/bookingRepository";
import { listingRepository } from "@/repositories/listingRepository";
import { calculateRefundQuote } from "@/services/cancellationService";
import { paymentService } from "@/services/paymentService";
import { assertBookingTransition } from "@/services/bookingStateMachine";

function overlaps(startA: Date, endA: Date, startB: Date, endB: Date) {
  return startA < endB && endA > startB;
}

function assertCancelableActor(actor: SessionUser, booking: { guestId: string; listing: { hostId: string } }) {
  if (actor.role === "ADMIN") {
    return;
  }

  if (actor.id !== booking.guestId && actor.id !== booking.listing.hostId) {
    throw new AuthorizationError("Only the guest, host, or admin can cancel this booking");
  }
}

export const bookingService = {
  async createBookingRequest(
    actor: SessionUser,
    input: { listingId: string; checkIn: Date; checkOut: Date; guestCount: number },
  ) {
    requireRole(actor, ["GUEST", "ADMIN"]);

    if (startOfDay(input.checkIn) < startOfDay(new Date())) {
      throw new ValidationError("checkIn must be today or later");
    }

    return prisma.$transaction(
      async (tx) => {
        await bookingRepository.acquireListingLock(tx, input.listingId);

        const listing = await listingRepository.findPublishedById(input.listingId, tx);

        if (!listing) {
          throw new NotFoundError("Listing not found");
        }

        if (listing.hostId === actor.id) {
          throw new ConflictError("Hosts cannot book their own listing");
        }

        if (input.guestCount > listing.maxGuests) {
          throw new ValidationError("guestCount exceeds listing capacity");
        }

        const conflictingBooking = await bookingRepository.findOverlappingBlockingBooking(tx, {
          listingId: input.listingId,
          checkIn: input.checkIn,
          checkOut: input.checkOut,
        });

        if (conflictingBooking) {
          throw new ConflictError("These dates are no longer available");
        }

        const conflictingBlock = listing.availabilityBlocks.find((block) =>
          overlaps(block.startDate, block.endDate, input.checkIn, input.checkOut),
        );

        if (conflictingBlock) {
          throw new ConflictError("Host availability blocks make these dates unavailable");
        }

        const pricing = calculateBookingPrice({
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          baseNightlyRateCents: listing.baseNightlyRateCents,
          cleaningFeeCents: listing.cleaningFeeCents,
          serviceFeeCents: listing.serviceFeeCents,
          rules: listing.pricingRules,
        });

        const booking = await bookingRepository.createRequest(tx, {
          listingId: listing.id,
          guestId: actor.id,
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          guestCount: input.guestCount,
          status: "REQUESTED",
          subtotalCents: pricing.subtotalCents,
          cleaningFeeCents: pricing.cleaningFeeCents,
          serviceFeeCents: pricing.serviceFeeCents,
          seasonalAdjustmentCents: pricing.seasonalAdjustmentCents,
          totalCents: pricing.totalCents,
        });

        await auditRepository.log(tx, {
          actorId: actor.id,
          entityType: "BOOKING",
          entityId: booking.id,
          action: "booking.requested",
          metadata: {
            listingId: listing.id,
            checkIn: input.checkIn.toISOString(),
            checkOut: input.checkOut.toISOString(),
          },
        });

        return booking;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  },

  async approveBooking(actor: SessionUser, bookingId: string) {
    return prisma.$transaction(
      async (tx) => {
        const booking = await bookingRepository.findById(bookingId, tx);

        if (!booking) {
          throw new NotFoundError("Booking not found");
        }

        requireOwnershipOrAdmin(actor, booking.listing.hostId);

        await bookingRepository.acquireListingLock(tx, booking.listingId);

        const lockedBooking = await bookingRepository.findById(bookingId, tx);

        if (!lockedBooking) {
          throw new NotFoundError("Booking not found");
        }

        assertBookingTransition(lockedBooking.status, "APPROVED");

        const conflictingBooking = await bookingRepository.findOverlappingBlockingBooking(tx, {
          listingId: lockedBooking.listingId,
          checkIn: lockedBooking.checkIn,
          checkOut: lockedBooking.checkOut,
          excludeBookingId: lockedBooking.id,
        });

        if (conflictingBooking) {
          throw new ConflictError("Another reservation already secured these dates");
        }

        const updatedBooking = await bookingRepository.updateBooking(tx, lockedBooking.id, {
          status: "APPROVED",
          approvedAt: new Date(),
        });

        await auditRepository.log(tx, {
          actorId: actor.id,
          entityType: "BOOKING",
          entityId: updatedBooking.id,
          action: "booking.approved",
          metadata: {
            listingId: booking.listingId,
            previousStatus: lockedBooking.status,
          },
        });

        return updatedBooking;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  },

  async payBooking(actor: SessionUser, bookingId: string, paymentMethodToken: string) {
    return prisma.$transaction(
      async (tx) => {
        const booking = await bookingRepository.findById(bookingId, tx);

        if (!booking) {
          throw new NotFoundError("Booking not found");
        }

        requireGuestBookingActor(actor, booking.guestId);

        await bookingRepository.acquireListingLock(tx, booking.listingId);

        const lockedBooking = await bookingRepository.findById(bookingId, tx);

        if (!lockedBooking) {
          throw new NotFoundError("Booking not found");
        }

        assertBookingTransition(lockedBooking.status, "PAID");

        const conflictingBooking = await bookingRepository.findOverlappingBlockingBooking(tx, {
          listingId: lockedBooking.listingId,
          checkIn: lockedBooking.checkIn,
          checkOut: lockedBooking.checkOut,
          excludeBookingId: lockedBooking.id,
        });

        if (conflictingBooking) {
          throw new ConflictError("Another reservation already secured these dates");
        }

        const payment = await paymentService.capturePayment({
          bookingId: lockedBooking.id,
          amountCents: lockedBooking.totalCents,
          paymentMethodToken,
        });

        const savedPayment = await bookingRepository.upsertPayment(tx, lockedBooking.id, {
          providerReference: payment.providerReference,
          amountCents: payment.amountCents,
          status: payment.status,
          processorPayload: payment.processorPayload,
        });

        const updatedBooking = await bookingRepository.updateBooking(tx, lockedBooking.id, {
          status: "PAID",
          paidAt: new Date(),
        });

        await auditRepository.log(tx, {
          actorId: actor.id,
          entityType: "PAYMENT",
          entityId: savedPayment.id,
          action: "payment.captured",
          metadata: {
            providerReference: payment.providerReference,
            amountCents: payment.amountCents,
            previousStatus: lockedBooking.status,
          },
        });

        return updatedBooking;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  },

  async cancelBooking(actor: SessionUser, bookingId: string, reason: string) {
    return prisma.$transaction(
      async (tx) => {
        const booking = await bookingRepository.findById(bookingId, tx);

        if (!booking) {
          throw new NotFoundError("Booking not found");
        }

        assertCancelableActor(actor, booking);

        await bookingRepository.acquireListingLock(tx, booking.listingId);

        const lockedBooking = await bookingRepository.findById(bookingId, tx);

        if (!lockedBooking) {
          throw new NotFoundError("Booking not found");
        }

        const isHostDecision = actor.role === "ADMIN" || actor.id === booking.listing.hostId;
        const nextStatus: BookingStatus =
          lockedBooking.status === "REQUESTED" && isHostDecision ? "REJECTED" : "CANCELLED";

        assertBookingTransition(lockedBooking.status, nextStatus);

        const cancelledAt = new Date();
        let refundQuote = null;

        if (lockedBooking.status === "PAID" && lockedBooking.payment) {
          refundQuote = calculateRefundQuote({
            cancellationPolicy: lockedBooking.listing.cancellationPolicy,
            checkIn: lockedBooking.checkIn,
            subtotalCents: lockedBooking.subtotalCents,
            seasonalAdjustmentCents: lockedBooking.seasonalAdjustmentCents,
            cleaningFeeCents: lockedBooking.cleaningFeeCents,
            serviceFeeCents: lockedBooking.serviceFeeCents,
            cancelledAt,
          });

          if (refundQuote.refundableAmountCents > 0) {
            const refund = await paymentService.refundPayment({
              providerReference: lockedBooking.payment.providerReference,
              amountCents: refundQuote.refundableAmountCents,
            });

            await bookingRepository.upsertPayment(tx, lockedBooking.id, {
              providerReference: refund.providerReference,
              amountCents: lockedBooking.payment.amountCents,
              status: refund.status,
              processorPayload: refund.processorPayload,
              refundedAt: cancelledAt,
            });
          }
        }

        const updatedBooking = await bookingRepository.updateBooking(tx, lockedBooking.id, {
          status: nextStatus,
          cancellationReason: reason,
          cancelledAt,
        });

        await auditRepository.log(tx, {
          actorId: actor.id,
          entityType: "BOOKING",
          entityId: lockedBooking.id,
          action: nextStatus === "REJECTED" ? "booking.rejected" : "booking.cancelled",
          metadata: {
            reason,
            refundQuote,
            previousStatus: lockedBooking.status,
          },
        });

        return {
          booking: updatedBooking,
          refundQuote,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  },

  async getHostInbox(actor: SessionUser) {
    requireRole(actor, ["HOST", "ADMIN"]);
    return bookingRepository.findBookingsForHost(actor.id);
  },

  async getGuestTrips(actor: SessionUser) {
    requireRole(actor, ["GUEST", "ADMIN"]);
    return bookingRepository.findBookingsForGuest(actor.id);
  },
};

// ⚠️ SENIOR NOTE: Approval and payment both re-check overlap under a lock because request-time availability is not enough to guarantee integrity.
