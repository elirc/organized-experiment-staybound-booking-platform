/**
 * What this file does:
 * Owns listing search, listing creation, availability presentation, and host-facing listing reads.
 * What calls it:
 * src/app/api/listings/route.ts, src/app/api/listings/[listingId]/availability/route.ts, and server pages.
 * What it calls:
 * src/repositories/listingRepository.ts, src/lib/pricing/pricingEngine.ts, and authorization guards.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Mixing search filters and business rules inside React components instead of enforcing them at the service boundary.
 */
import type { Prisma } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/session";
import { requireRole } from "@/lib/guards/authorization";
import { NotFoundError } from "@/lib/http/errors";
import { calculateBookingPrice } from "@/lib/pricing/pricingEngine";
import { listingRepository } from "@/repositories/listingRepository";

function overlaps(startA: Date, endA: Date, startB: Date, endB: Date) {
  return startA < endB && endA > startB;
}

export const listingService = {
  async createListing(actor: SessionUser, data: Prisma.ListingUncheckedCreateInput) {
    requireRole(actor, ["HOST", "ADMIN"]);
    return listingRepository.create(actor.id, data);
  },

  async getPublicListing(listingId: string) {
    const listing = await listingRepository.findPublishedById(listingId);

    if (!listing) {
      throw new NotFoundError("Listing not found");
    }

    return listing;
  },

  async searchListings(filters: {
    city?: string;
    country?: string;
    guestCount?: number;
    checkIn?: Date;
    checkOut?: Date;
    minNightlyRateCents?: number;
    maxNightlyRateCents?: number;
  }) {
    const listings = await listingRepository.findSearchCandidates(filters);

    return listings
      .filter((listing) => {
        if (!filters.checkIn || !filters.checkOut) {
          return true;
        }

        const hasBookingConflict = listing.bookings.some(
          (booking) =>
            ["APPROVED", "PAID"].includes(booking.status) &&
            overlaps(booking.checkIn, booking.checkOut, filters.checkIn!, filters.checkOut!),
        );

        const hasBlockConflict = listing.availabilityBlocks.some((block) =>
          overlaps(block.startDate, block.endDate, filters.checkIn!, filters.checkOut!),
        );

        return !hasBookingConflict && !hasBlockConflict;
      })
      .map((listing) => {
        const quote =
          filters.checkIn && filters.checkOut
            ? calculateBookingPrice({
                checkIn: filters.checkIn,
                checkOut: filters.checkOut,
                baseNightlyRateCents: listing.baseNightlyRateCents,
                cleaningFeeCents: listing.cleaningFeeCents,
                serviceFeeCents: listing.serviceFeeCents,
                rules: listing.pricingRules,
              })
            : null;

        return {
          ...listing,
          averageRating:
            listing.reviews.length > 0
              ? Number(
                  (
                    listing.reviews.reduce((sum, review) => sum + review.rating, 0) /
                    listing.reviews.length
                  ).toFixed(1),
                )
              : null,
          pricingPreview: quote,
        };
      })
      .filter((listing) => {
        const nightlyRate = listing.baseNightlyRateCents;

        if (
          filters.minNightlyRateCents !== undefined &&
          nightlyRate < filters.minNightlyRateCents
        ) {
          return false;
        }

        if (
          filters.maxNightlyRateCents !== undefined &&
          nightlyRate > filters.maxNightlyRateCents
        ) {
          return false;
        }

        return true;
      });
  },

  async getAvailabilityCalendar(listingId: string) {
    const listing = await this.getPublicListing(listingId);

    return {
      listingId: listing.id,
      pricingRules: listing.pricingRules,
      blockedRanges: [
        ...listing.availabilityBlocks.map((block) => ({
          id: block.id,
          startDate: block.startDate,
          endDate: block.endDate,
          source: block.reason,
          note: block.note,
        })),
        ...listing.bookings
          .filter((booking) => ["APPROVED", "PAID"].includes(booking.status))
          .map((booking) => ({
            id: booking.id,
            startDate: booking.checkIn,
            endDate: booking.checkOut,
            source: booking.status,
            note: "Reserved booking",
          })),
      ],
    };
  },

  async getHostListings(actor: SessionUser) {
    requireRole(actor, ["HOST", "ADMIN"]);
    return listingRepository.findHostListings(actor.id);
  },
};

// ⚠️ SENIOR NOTE: Availability is filtered in the service so the same rule applies to the API and any future internal consumers.
