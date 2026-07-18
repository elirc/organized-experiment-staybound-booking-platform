"use client";

import { Button } from "@/components/ui/button";
import { useCancelBooking } from "@/hooks/useHostInbox";
import { useGuestTrips, usePayBooking } from "@/hooks/useGuestTrips";
import { formatCurrency, formatDate } from "@/lib/formatters";

export function GuestTrips() {
  const tripsQuery = useGuestTrips();
  const payMutation = usePayBooking();
  const cancelMutation = useCancelBooking();

  if (tripsQuery.isLoading) {
    return <div className="glass-card rounded-3xl p-6">Loading guest trips...</div>;
  }

  if (tripsQuery.isError) {
    return <div className="glass-card rounded-3xl p-6 text-coral">{tripsQuery.error.message}</div>;
  }

  return (
    <div className="grid gap-4">
      {tripsQuery.data?.data.map((booking) => (
        <article className="glass-card rounded-[1.6rem] p-6 shadow-card" key={booking.id}>
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="space-y-2">
              <p className="headline text-3xl text-ink">{booking.listing.title}</p>
              <p className="text-sm text-ink/60">
                {formatDate(booking.checkIn)} to {formatDate(booking.checkOut)} in {booking.listing.city},{" "}
                {booking.listing.country}
              </p>
              <p className="text-sm text-ink/70">
                Status: <span className="font-semibold">{booking.status}</span> • Total{" "}
                {formatCurrency(booking.totalCents)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {booking.status === "APPROVED" ? (
                <Button
                  disabled={payMutation.isPending}
                  onClick={() =>
                    payMutation.mutate({
                      bookingId: booking.id,
                      paymentMethodToken: "tok_learning_project_4242",
                    })
                  }
                >
                  Pay mock invoice
                </Button>
              ) : null}
              {["REQUESTED", "APPROVED", "PAID"].includes(booking.status) ? (
                <Button
                  disabled={cancelMutation.isPending}
                  variant="secondary"
                  onClick={() =>
                    cancelMutation.mutate({
                      bookingId: booking.id,
                      reason: "Guest cancelled the booking.",
                    })
                  }
                >
                  Cancel trip
                </Button>
              ) : null}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
