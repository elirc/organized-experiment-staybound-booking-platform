/**
 * What this file does:
 * Captures a mock payment for an approved booking.
 * What calls it:
 * src/hooks/useGuestTrips.ts.
 * What it calls:
 * Auth resolution, payment schema validation, and src/services/bookingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Trusting a client-provided amount instead of capturing the server-owned booking total.
 */
import { getSessionUser } from "@/lib/auth/session";
import { runRoute } from "@/lib/http/api";
import { payBookingSchema } from "@/lib/validation/bookingSchemas";
import { bookingService } from "@/services/bookingService";

export async function POST(
  request: Request,
  context: { params: Promise<{ bookingId: string }> },
) {
  return runRoute(async () => {
    const actor = await getSessionUser();
    const payload = payBookingSchema.parse(await request.json());
    const { bookingId } = await context.params;
    const data = await bookingService.payBooking(actor, bookingId, payload.paymentMethodToken);

    return { data };
  });
}

// ⚠️ SENIOR NOTE: Payment capture keeps the overlap re-check because stale approved requests can still race.
