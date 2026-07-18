/**
 * What this file does:
 * Owns listing persistence, including search-oriented queries with the related data needed for availability and pricing.
 * What calls it:
 * src/services/listingService.ts and src/services/bookingService.ts.
 * What it calls:
 * Prisma query methods on Listing, SeasonalPricingRule, AvailabilityBlock, and Review.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Returning listings without the related bookings and blocks, then forcing the service layer into an N+1 loop.
 */
import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import type { DbClient } from "@/lib/db/types";

const listingCalendarInclude = {
  host: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  },
  pricingRules: true,
  availabilityBlocks: true,
  bookings: {
    select: {
      id: true,
      checkIn: true,
      checkOut: true,
      status: true,
    },
  },
  reviews: {
    select: {
      id: true,
      rating: true,
      body: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "desc" as const,
    },
  },
} satisfies Prisma.ListingInclude;

export const listingRepository = {
  create(hostId: string, data: Prisma.ListingUncheckedCreateInput) {
    return prisma.listing.create({
      data: {
        ...data,
        hostId,
      },
      include: listingCalendarInclude,
    });
  },

  findPublishedById(listingId: string, db: DbClient = prisma) {
    return db.listing.findFirst({
      where: {
        id: listingId,
        status: "PUBLISHED",
      },
      include: listingCalendarInclude,
    });
  },

  findById(listingId: string, db: DbClient = prisma) {
    return db.listing.findUnique({
      where: { id: listingId },
      include: listingCalendarInclude,
    });
  },

  findSearchCandidates(filters: {
    city?: string;
    country?: string;
    guestCount?: number;
  }) {
    return prisma.listing.findMany({
      where: {
        status: "PUBLISHED",
        city: filters.city
          ? {
              contains: filters.city,
              mode: "insensitive",
            }
          : undefined,
        country: filters.country
          ? {
              contains: filters.country,
              mode: "insensitive",
            }
          : undefined,
        maxGuests: filters.guestCount
          ? {
              gte: filters.guestCount,
            }
          : undefined,
      },
      include: listingCalendarInclude,
      orderBy: [{ createdAt: "desc" }],
    });
  },

  findHostListings(hostId: string) {
    return prisma.listing.findMany({
      where: { hostId },
      include: {
        bookings: {
          select: {
            id: true,
            status: true,
            checkIn: true,
            checkOut: true,
            guestId: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    });
  },
};

// ⚠️ SENIOR NOTE: Search preloads relations in one query because availability logic becomes correctness-critical once traffic grows.
