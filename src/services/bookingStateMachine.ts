/**
 * What this file does:
 * Defines the allowed booking status transitions so workflow rules stay explicit and testable.
 * What calls it:
 * src/services/bookingService.ts and tests under src/tests.
 * What it calls:
 * ConflictError from src/lib/http/errors.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Encoding transitions as scattered if-statements and accidentally allowing illegal jumps like REQUESTED -> PAID.
 */
import type { BookingStatus } from "@prisma/client";

import { ConflictError } from "@/lib/http/errors";

const allowedTransitions: Record<BookingStatus, BookingStatus[]> = {
  REQUESTED: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["PAID", "CANCELLED"],
  REJECTED: [],
  PAID: ["CANCELLED", "COMPLETED"],
  CANCELLED: [],
  COMPLETED: [],
};

export function assertBookingTransition(current: BookingStatus, next: BookingStatus) {
  if (!allowedTransitions[current].includes(next)) {
    throw new ConflictError(`Cannot move booking from ${current} to ${next}`);
  }
}

// ⚠️ SENIOR NOTE: Centralizing state transitions keeps future workflow changes from silently opening illegal paths.
