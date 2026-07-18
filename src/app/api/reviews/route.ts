/**
 * What this file does:
 * Creates a post-stay review tied to a completed booking.
 * What calls it:
 * Any review submission UI or test harness.
 * What it calls:
 * Auth resolution, review validation, and src/services/reviewService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Creating reviews directly from listing ids without proving the reviewer actually stayed there.
 */
import { getSessionUser } from "@/lib/auth/session";
import { runRoute } from "@/lib/http/api";
import { createReviewSchema } from "@/lib/validation/reviewSchemas";
import { reviewService } from "@/services/reviewService";

export async function POST(request: Request) {
  return runRoute(async () => {
    const actor = await getSessionUser();
    const payload = createReviewSchema.parse(await request.json());
    const data = await reviewService.createReview(actor, payload);

    return { data };
  });
}

// ⚠️ SENIOR NOTE: Review creation stays behind the service because “completed stay” is a business rule, not a payload shape.
