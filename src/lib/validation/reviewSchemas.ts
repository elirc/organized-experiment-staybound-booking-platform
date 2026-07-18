/**
 * What this file does:
 * Validates review payloads so only well-formed ratings and comments enter the review service.
 * What calls it:
 * src/app/api/reviews/route.ts.
 * What it calls:
 * Zod primitives only.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Forgetting to bound ratings and accidentally allowing values that break averages and trust signals.
 */
import { z } from "zod";

export const createReviewSchema = z.object({
  bookingId: z.string().min(3),
  rating: z.number().int().min(1).max(5),
  body: z.string().min(30).max(600),
});

// ⚠️ SENIOR NOTE: Review inputs look harmless, but weak validation can poison listing reputation data very quickly.
