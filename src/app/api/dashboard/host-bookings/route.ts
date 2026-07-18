/**
 * What this file does:
 * Returns the host booking inbox for the current actor.
 * What calls it:
 * src/hooks/useHostInbox.ts and the host dashboard page.
 * What it calls:
 * src/lib/auth/session.ts and src/services/bookingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Querying host-owned bookings directly in the route without a service-level role check.
 */
import { getSessionUser } from "@/lib/auth/session";
import { runRoute } from "@/lib/http/api";
import { bookingService } from "@/services/bookingService";

export async function GET() {
  return runRoute(async () => {
    const actor = await getSessionUser();
    const data = await bookingService.getHostInbox(actor);

    return { data };
  });
}

// ⚠️ SENIOR NOTE: The route trusts only the session actor; the service still performs the role gate and owner scoping.
