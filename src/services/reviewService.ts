/**
 * What this file does:
 * Validates and creates post-stay reviews tied to real bookings.
 * What calls it:
 * src/app/api/reviews/route.ts.
 * What it calls:
 * src/repositories/bookingRepository.ts, src/repositories/reviewRepository.ts, and src/repositories/auditRepository.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Letting any authenticated user review a listing instead of proving they completed a booking.
 */
import { isAfter } from "date-fns";

import type { SessionUser } from "@/lib/auth/session";
import { requireGuestBookingActor } from "@/lib/guards/authorization";
import { ConflictError, NotFoundError } from "@/lib/http/errors";
import { prisma } from "@/lib/db/prisma";
import { auditRepository } from "@/repositories/auditRepository";
import { bookingRepository } from "@/repositories/bookingRepository";
import { reviewRepository } from "@/repositories/reviewRepository";

export const reviewService = {
  async createReview(
    actor: SessionUser,
    input: { bookingId: string; rating: number; body: string },
  ) {
    const booking = await bookingRepository.findById(input.bookingId);

    if (!booking) {
      throw new NotFoundError("Booking not found");
    }

    requireGuestBookingActor(actor, booking.guestId);

    if (!["PAID", "COMPLETED"].includes(booking.status)) {
      throw new ConflictError("Only completed stays can be reviewed");
    }

    if (isAfter(booking.checkOut, new Date())) {
      throw new ConflictError("You can review only after checkout");
    }

    const existingReview = await reviewRepository.findByBookingId(input.bookingId);

    if (existingReview) {
      throw new ConflictError("This booking already has a review");
    }

    return prisma.$transaction(async (tx) => {
      const review = await reviewRepository.create(tx, {
        bookingId: booking.id,
        listingId: booking.listingId,
        authorId: actor.id,
        recipientId: booking.listing.hostId,
        rating: input.rating,
        body: input.body,
      });

      await auditRepository.log(tx, {
        actorId: actor.id,
        entityType: "REVIEW",
        entityId: review.id,
        action: "review.created",
        metadata: {
          bookingId: booking.id,
          listingId: booking.listingId,
          rating: input.rating,
        },
      });

      return review;
    });
  },
};

// ⚠️ SENIOR NOTE: Tying reviews to bookings prevents reputation fraud and keeps moderation tied to a real stay.
