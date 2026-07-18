/**
 * What this file does:
 * Returns the guest trip list for the current actor.
 * What calls it:
 * src/hooks/useGuestTrips.ts and the guest dashboard page.
 * What it calls:
 * src/lib/auth/session.ts and src/services/bookingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Forgetting to scope the query to the authenticated guest and leaking another user's trips.
 */
import { getSessionUser } from "@/lib/auth/session";
import { runRoute } from "@/lib/http/api";
import { bookingService } from "@/services/bookingService";

export async function GET() {
  return runRoute(async () => {
    const actor = await getSessionUser();
    const data = await bookingService.getGuestTrips(actor);

    return { data };
  });
}

// ⚠️ SENIOR NOTE: Guest trip reads are just as sensitive as writes because travel history is personal data.
