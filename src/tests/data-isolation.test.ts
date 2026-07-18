import { beforeEach, describe, expect, it, vi } from "vitest";

import { bookingService } from "@/services/bookingService";

const findBookingsForGuest = vi.fn();

vi.mock("@/repositories/bookingRepository", async () => {
  const actual = await vi.importActual<typeof import("@/repositories/bookingRepository")>(
    "@/repositories/bookingRepository",
  );

  return {
    ...actual,
    bookingRepository: {
      ...actual.bookingRepository,
      findBookingsForGuest,
    },
  };
});

describe("guest trip ownership scoping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findBookingsForGuest.mockResolvedValue([]);
  });

  it("scopes the guest trip query to the authenticated guest id", async () => {
    // Why this matters:
    // Travel history is personal data, so the service must never accept caller-controlled owner ids.
    // Production bug caught:
    // A sloppy dashboard query could return another guest's bookings if the actor id is not enforced centrally.
    await bookingService.getGuestTrips({
      id: "guest-demo",
      email: "guest@example.com",
      name: "Grace Guest",
      role: "GUEST",
    });

    expect(findBookingsForGuest).toHaveBeenCalledWith("guest-demo");
  });
});
