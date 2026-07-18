/**
 * What this file does:
 * Centralizes role and ownership checks so permission rules stay reviewable and do not leak into UI files.
 * What calls it:
 * Services in src/services/listingService.ts, src/services/bookingService.ts, and src/services/reviewService.ts.
 * What it calls:
 * Error classes from src/lib/http/errors.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Checking only a parent resource role and forgetting to verify ownership of the actual child entity.
 */
import type { UserRole } from "@prisma/client";

import type { SessionUser } from "@/lib/auth/session";
import { AuthorizationError } from "@/lib/http/errors";

export function requireRole(user: SessionUser, roles: readonly UserRole[]) {
  if (!roles.includes(user.role)) {
    throw new AuthorizationError();
  }
}

export function requireOwnershipOrAdmin(user: SessionUser, ownerId: string) {
  if (user.role === "ADMIN") {
    return;
  }

  if (user.id !== ownerId) {
    throw new AuthorizationError("You do not own this resource");
  }
}

export function requireGuestBookingActor(user: SessionUser, guestId: string) {
  if (user.role === "ADMIN") {
    return;
  }

  if (user.role !== "GUEST" || user.id !== guestId) {
    throw new AuthorizationError("Only the booking guest can perform this action");
  }
}

// ⚠️ SENIOR NOTE: Ownership checks belong close to the service transaction, not just in a page-level conditional.
