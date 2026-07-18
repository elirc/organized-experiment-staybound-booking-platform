/**
 * What this file does:
 * Exposes listing search for guests and listing creation for hosts.
 * What calls it:
 * src/hooks/useListings.ts and any future host listing creation UI.
 * What it calls:
 * Validation schemas in src/lib/validation/listingSchemas.ts, auth in src/lib/auth/session.ts, and src/services/listingService.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Branching on request method in one giant function and mixing auth, parsing, and business rules together.
 */
import { getSessionUser } from "@/lib/auth/session";
import { runRoute } from "@/lib/http/api";
import {
  createListingSchema,
  searchListingsSchema,
} from "@/lib/validation/listingSchemas";
import { listingService } from "@/services/listingService";

export async function GET(request: Request) {
  return runRoute(async () => {
    const { searchParams } = new URL(request.url);
    const filters = searchListingsSchema.parse(Object.fromEntries(searchParams.entries()));
    const data = await listingService.searchListings(filters);

    return { data };
  });
}

export async function POST(request: Request) {
  return runRoute(async () => {
    const actor = await getSessionUser();
    const payload = createListingSchema.parse(await request.json());
    const data = await listingService.createListing(actor, payload);

    return { data };
  });
}

// ⚠️ SENIOR NOTE: Search stays public, but creation still goes through the same service boundary as every privileged write.
