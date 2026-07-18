/**
 * What this file does:
 * Encapsulates booking persistence, overlap checks, dashboard queries, and payment writes.
 * What calls it:
 * src/services/bookingService.ts.
 * What it calls:
 * Prisma booking and payment queries plus a Postgres advisory lock via raw SQL.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Checking for overlap outside the same transaction that performs the state transition.
 */
import { BookingStatus, Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import type { DbClient } from "@/lib/db/types";

const bookingInclude = {
  listing: {
    include: {
      host: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  },
  guest: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  },
  payment: true,
} satisfies Prisma.BookingInclude;

const blockingStatuses: BookingStatus[] = ["APPROVED", "PAID"];

export const bookingRepository = {
  async acquireListingLock(db: DbClient, listingId: string) {
    // The advisory lock serializes booking mutations per listing without blocking unrelated listings.
    await db.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${listingId}))`);
  },

  findOverlappingBlockingBooking(
    db: DbClient,
    input: {
      listingId: string;
      checkIn: Date;
      checkOut: Date;
      excludeBookingId?: string;
    },
  ) {
    return db.booking.findFirst({
      where: {
        listingId: input.listingId,
        id: input.excludeBookingId
          ? {
              not: input.excludeBookingId,
            }
          : undefined,
        status: {
          in: blockingStatuses,
        },
        checkIn: {
          lt: input.checkOut,
        },
        checkOut: {
          gt: input.checkIn,
        },
      },
    });
  },

  createRequest(
    db: DbClient,
    data: Prisma.BookingUncheckedCreateInput,
  ) {
    return db.booking.create({
      data,
      include: bookingInclude,
    });
  },

  findById(bookingId: string, db: DbClient = prisma) {
    return db.booking.findUnique({
      where: { id: bookingId },
      include: bookingInclude,
    });
  },

  updateBooking(
    db: DbClient,
    bookingId: string,
    data: Prisma.BookingUncheckedUpdateInput,
  ) {
    return db.booking.update({
      where: { id: bookingId },
      data,
      include: bookingInclude,
    });
  },

  upsertPayment(
    db: DbClient,
    bookingId: string,
    data: Omit<Prisma.PaymentUncheckedCreateInput, "bookingId">,
  ) {
    return db.payment.upsert({
      where: { bookingId },
      create: {
        bookingId,
        ...data,
      },
      update: data,
    });
  },

  findBookingsForHost(hostId: string) {
    return prisma.booking.findMany({
      where: {
        listing: {
          hostId,
        },
      },
      include: bookingInclude,
      orderBy: {
        createdAt: "desc",
      },
    });
  },

  findBookingsForGuest(guestId: string) {
    return prisma.booking.findMany({
      where: {
        guestId,
      },
      include: bookingInclude,
      orderBy: {
        createdAt: "desc",
      },
    });
  },
};

// ⚠️ SENIOR NOTE: The overlap query and the write must stay inside the same transaction or concurrent approvals can still overbook.
