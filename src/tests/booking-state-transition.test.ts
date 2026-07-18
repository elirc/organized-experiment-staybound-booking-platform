import { describe, expect, it } from "vitest";

import { assertBookingTransition } from "@/services/bookingStateMachine";

describe("booking state transitions", () => {
  it("rejects skipping directly from REQUESTED to PAID", () => {
    // Why this matters:
    // Payment should never happen before host approval, or the system can charge for dates that were never accepted.
    // Production bug caught:
    // A missing transition guard here would let future route changes bypass the host approval workflow entirely.
    expect(() => assertBookingTransition("REQUESTED", "PAID")).toThrow(
      "Cannot move booking from REQUESTED to PAID",
    );
  });
});
