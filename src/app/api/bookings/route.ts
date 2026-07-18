/**
 * What this file does:
 * Creates new booking requests for guests.
 * What calls it:
 * src/hooks/useCreateBooking.ts and the listing booking panel.
 * What it calls:
 * src/lib/auth/session.ts, src/lib/validation/bookingSchemas.ts, and src/services/bookingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Treating booking creation as a plain insert and skipping server-owned pricing and availability checks.
 */
import { getSessionUser } from "@/lib/auth/session";
import { runRoute } from "@/lib/http/api";
import { createBookingSchema } from "@/lib/validation/bookingSchemas";
import { bookingService } from "@/services/bookingService";

export async function POST(request: Request) {
  return runRoute(async () => {
    const actor = await getSessionUser();
    const payload = createBookingSchema.parse(await request.json());
    const data = await bookingService.createBookingRequest(actor, payload);

    return { data };
  });
}

// ⚠️ SENIOR NOTE: The route only validates shape; the service still owns overlap, pricing, and capacity enforcement.
