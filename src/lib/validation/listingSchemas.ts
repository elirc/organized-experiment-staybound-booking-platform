/**
 * What this file does:
 * Defines listing creation and search schemas so route handlers validate data before business logic runs.
 * What calls it:
 * src/app/api/listings/route.ts and src/services/listingService.ts.
 * What it calls:
 * Shared validation helpers from src/lib/validation/common.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Letting optional filters through as untyped strings and then comparing them incorrectly in repository queries.
 */
import { z } from "zod";

import { dateRangeSchema, positiveCentsSchema } from "@/lib/validation/common";

export const createListingSchema = z.object({
  title: z.string().min(5).max(120),
  city: z.string().min(2).max(80),
  country: z.string().min(2).max(80),
  description: z.string().min(30).max(1200),
  baseNightlyRateCents: positiveCentsSchema.min(5000),
  cleaningFeeCents: positiveCentsSchema,
  serviceFeeCents: positiveCentsSchema,
  maxGuests: z.number().int().min(1).max(16),
  cancellationPolicy: z.enum(["FLEXIBLE", "MODERATE", "STRICT"]),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
  heroImageUrl: z.string().url().optional(),
});

export const searchListingsSchema = dateRangeSchema
  .partial()
  .extend({
    city: z.string().trim().min(2).max(80).optional(),
    country: z.string().trim().min(2).max(80).optional(),
    guestCount: z.coerce.number().int().min(1).max(16).optional(),
    minNightlyRateCents: z.coerce.number().int().min(0).optional(),
    maxNightlyRateCents: z.coerce.number().int().min(0).optional(),
  })
  .refine(
    (value) =>
      value.minNightlyRateCents === undefined ||
      value.maxNightlyRateCents === undefined ||
      value.minNightlyRateCents <= value.maxNightlyRateCents,
    {
      message: "minNightlyRateCents cannot exceed maxNightlyRateCents",
      path: ["minNightlyRateCents"],
    },
  );

// ⚠️ SENIOR NOTE: Search filters are still a trust boundary because malformed dates can corrupt availability logic.
