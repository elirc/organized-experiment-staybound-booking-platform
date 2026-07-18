/**
 * What this file does:
 * Lets a host approve a booking request.
 * What calls it:
 * src/hooks/useHostInbox.ts.
 * What it calls:
 * Auth resolution, approval schema validation, and src/services/bookingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Updating status directly here and forgetting to re-check overlap under concurrency.
 */
import { getSessionUser } from "@/lib/auth/session";
import { runRoute } from "@/lib/http/api";
import { approveBookingSchema } from "@/lib/validation/bookingSchemas";
import { bookingService } from "@/services/bookingService";

export async function POST(
  request: Request,
  context: { params: Promise<{ bookingId: string }> },
) {
  return runRoute(async () => {
    const actor = await getSessionUser();
    approveBookingSchema.parse(await request.json());
    const { bookingId } = await context.params;
    const data = await bookingService.approveBooking(actor, bookingId);

    return { data };
  });
}

// ⚠️ SENIOR NOTE: Approval is the real inventory-reserving step, so it must stay inside the serialized service transaction.
