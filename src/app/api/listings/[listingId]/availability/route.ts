/**
 * What this file does:
 * Returns the pricing rules and blocked ranges that make up a listing availability calendar.
 * What calls it:
 * Listing detail experiences and any future calendar widgets.
 * What it calls:
 * src/services/listingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Exposing raw bookings without collapsing them into the calendar-oriented shape the UI actually needs.
 */
import { runRoute } from "@/lib/http/api";
import { listingService } from "@/services/listingService";

export async function GET(
  _request: Request,
  context: { params: Promise<{ listingId: string }> },
) {
  return runRoute(async () => {
    const { listingId } = await context.params;
    const data = await listingService.getAvailabilityCalendar(listingId);

    return { data };
  });
}

// ⚠️ SENIOR NOTE: Calendar APIs should expose only the minimum occupancy signal needed by the UI, not sensitive guest data.
