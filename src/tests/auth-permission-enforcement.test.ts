import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/dashboard/host-bookings/route";

const getSessionUser = vi.fn();
const findBookingsForHost = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getSessionUser,
}));

vi.mock("@/repositories/bookingRepository", () => ({
  bookingRepository: {
    findBookingsForHost,
  },
}));

describe("host booking inbox authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects a guest actor from the protected host inbox endpoint", async () => {
    // Why this matters:
    // Host operations expose booking and guest data, so a guest hitting this route must fail before any host-scoped query runs.
    // Production bug caught:
    // A missing role check here would leak another host's operational data to regular users.
    getSessionUser.mockResolvedValue({
      id: "guest-demo",
      email: "guest@example.com",
      name: "Grace Guest",
      role: "GUEST",
    });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.code).toBe("FORBIDDEN");
    expect(findBookingsForHost).not.toHaveBeenCalled();
  });
});
