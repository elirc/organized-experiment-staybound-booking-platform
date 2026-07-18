/**
 * What this file does:
 * Validates booking request, approval, payment, and cancellation payloads before they reach booking business rules.
 * What calls it:
 * Booking API routes in src/app/api/bookings/**/route.ts.
 * What it calls:
 * Shared date helpers from src/lib/validation/common.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Validating only the payload shape and forgetting to guard state transitions like REQUESTED -> PAID directly.
 */
import { z } from "zod";

import { dateRangeSchema } from "@/lib/validation/common";

export const createBookingSchema = dateRangeSchema.extend({
  listingId: z.string().min(3),
  guestCount: z.number().int().min(1).max(16),
});

export const approveBookingSchema = z.object({
  approved: z.literal(true),
});

export const payBookingSchema = z.object({
  paymentMethodToken: z.string().min(10),
});

export const cancelBookingSchema = z.object({
  reason: z.string().min(5).max(240),
});

// ⚠️ SENIOR NOTE: Schema validation and state-transition validation are separate concerns; both are required.
