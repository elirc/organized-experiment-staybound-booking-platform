/**
 * What this file does:
 * Cancels a booking or rejects a pending request depending on actor and current status.
 * What calls it:
 * src/hooks/useHostInbox.ts and src/hooks/useGuestTrips.ts.
 * What it calls:
 * Auth resolution, cancellation schema validation, and src/services/bookingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Treating host rejection and guest cancellation as identical without preserving the status difference.
 */
import { getSessionUser } from "@/lib/auth/session";
import { runRoute } from "@/lib/http/api";
import { cancelBookingSchema } from "@/lib/validation/bookingSchemas";
import { bookingService } from "@/services/bookingService";

export async function POST(
  request: Request,
  context: { params: Promise<{ bookingId: string }> },
) {
  return runRoute(async () => {
    const actor = await getSessionUser();
    const payload = cancelBookingSchema.parse(await request.json());
    const { bookingId } = await context.params;
    const data = await bookingService.cancelBooking(actor, bookingId, payload.reason);

    return { data };
  });
}

// ⚠️ SENIOR NOTE: Preserving REJECTED vs CANCELLED keeps workflow analytics and customer support reasoning accurate later.
