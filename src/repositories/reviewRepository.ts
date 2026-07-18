/**
 * What this file does:
 * Persists reviews and exposes listing-level review lookups.
 * What calls it:
 * src/services/reviewService.ts.
 * What it calls:
 * Prisma review queries.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Allowing duplicate reviews for the same booking by forgetting a uniqueness boundary.
 */
import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import type { DbClient } from "@/lib/db/types";

export const reviewRepository = {
  create(db: DbClient, data: Prisma.ReviewUncheckedCreateInput) {
    return db.review.create({
      data,
    });
  },

  findByBookingId(bookingId: string, db: DbClient = prisma) {
    return db.review.findUnique({
      where: { bookingId },
    });
  },

  findForListing(listingId: string) {
    return prisma.review.findMany({
      where: { listingId },
      orderBy: {
        createdAt: "desc",
      },
    });
  },
};

// ⚠️ SENIOR NOTE: The unique bookingId path is the last line of defense against duplicate post-stay reviews.
