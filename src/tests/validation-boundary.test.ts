import { describe, expect, it } from "vitest";

import { createBookingSchema } from "@/lib/validation/bookingSchemas";

describe("booking validation boundary", () => {
  it("rejects a booking payload whose checkout is before checkin", () => {
    // Why this matters:
    // Bad date ordering creates negative-night bookings and corrupts pricing and availability logic downstream.
    // Production bug caught:
    // Without this boundary, a malformed payload could sneak past the UI and create nonsensical reservations.
    const result = createBookingSchema.safeParse({
      listingId: "listing-ocean-cabin",
      checkIn: "2026-06-10",
      checkOut: "2026-06-09",
      guestCount: 2,
    });

    expect(result.success).toBe(false);
  });
});
