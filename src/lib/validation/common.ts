/**
 * What this file does:
 * Holds shared validation helpers used by booking, listing, and search schemas.
 * What calls it:
 * Zod schema files under src/lib/validation.
 * What it calls:
 * Zod primitives only.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Validating dates as arbitrary strings and silently accepting invalid or timezone-shifted inputs.
 */
import { z } from "zod";

export const isoDateSchema = z.coerce.date();
export const positiveCentsSchema = z.number().int().min(0);

export const dateRangeSchema = z
  .object({
    checkIn: isoDateSchema,
    checkOut: isoDateSchema,
  })
  .refine((value) => value.checkOut > value.checkIn, {
    message: "checkOut must be after checkIn",
    path: ["checkOut"],
  });

// ⚠️ SENIOR NOTE: Date ordering is a business invariant, not a UI nicety, so it lives at the validation boundary.
