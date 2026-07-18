"use client";

import { Button } from "@/components/ui/button";
import { useApproveBooking, useCancelBooking, useHostInbox } from "@/hooks/useHostInbox";
import { formatCurrency, formatDate } from "@/lib/formatters";

export function HostInbox() {
  const bookingsQuery = useHostInbox();
  const approveMutation = useApproveBooking();
  const cancelMutation = useCancelBooking();

  if (bookingsQuery.isLoading) {
    return <div className="glass-card rounded-3xl p-6">Loading host inbox...</div>;
  }

  if (bookingsQuery.isError) {
    return <div className="glass-card rounded-3xl p-6 text-coral">{bookingsQuery.error.message}</div>;
  }

  return (
    <div className="grid gap-4">
      {bookingsQuery.data?.data.map((booking) => (
        <article className="glass-card rounded-[1.6rem] p-6 shadow-card" key={booking.id}>
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="space-y-2">
              <p className="headline text-3xl text-ink">{booking.listing.title}</p>
              <p className="text-sm text-ink/60">
                {booking.guest.name} requested {formatDate(booking.checkIn)} to {formatDate(booking.checkOut)}
              </p>
              <p className="text-sm text-ink/70">
                Status: <span className="font-semibold">{booking.status}</span> • Total{" "}
                {formatCurrency(booking.totalCents)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {booking.status === "REQUESTED" ? (
                <Button
                  disabled={approveMutation.isPending}
                  onClick={() => approveMutation.mutate(booking.id)}
                >
                  Approve
                </Button>
              ) : null}
              {["REQUESTED", "APPROVED", "PAID"].includes(booking.status) ? (
                <Button
                  disabled={cancelMutation.isPending}
                  variant="secondary"
                  onClick={() =>
                    cancelMutation.mutate({
                      bookingId: booking.id,
                      reason:
                        booking.status === "REQUESTED"
                          ? "Host declined the request."
                          : "Host cancelled the reservation.",
                    })
                  }
                >
                  {booking.status === "REQUESTED" ? "Decline" : "Cancel"}
                </Button>
              ) : null}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
