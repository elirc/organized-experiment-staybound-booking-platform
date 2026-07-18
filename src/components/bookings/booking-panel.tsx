"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useCreateBooking } from "@/hooks/useCreateBooking";
import { formatCurrency } from "@/lib/formatters";

type BookingPanelProps = {
  listingId: string;
  baseNightlyRateCents: number;
  cleaningFeeCents: number;
  serviceFeeCents: number;
  maxGuests: number;
};

export function BookingPanel(props: BookingPanelProps) {
  const bookingMutation = useCreateBooking();
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guestCount, setGuestCount] = useState(2);

  return (
    <aside className="glass-card rounded-[1.75rem] p-6 shadow-card">
      <p className="text-xs uppercase tracking-[0.2em] text-ink/45">Booking request</p>
      <p className="mt-2 text-3xl font-semibold text-ink">
        {formatCurrency(props.baseNightlyRateCents)} <span className="text-base text-ink/50">nightly</span>
      </p>
      <p className="mt-1 text-sm leading-6 text-ink/60">
        Cleaning fee {formatCurrency(props.cleaningFeeCents)} and service fee{" "}
        {formatCurrency(props.serviceFeeCents)} are applied server-side together with seasonal rules.
      </p>

      <div className="mt-5 grid gap-3">
        <input
          className="rounded-2xl border border-black/10 bg-white/60 px-4 py-3"
          type="date"
          value={checkIn}
          onChange={(event) => setCheckIn(event.target.value)}
        />
        <input
          className="rounded-2xl border border-black/10 bg-white/60 px-4 py-3"
          type="date"
          value={checkOut}
          onChange={(event) => setCheckOut(event.target.value)}
        />
        <input
          className="rounded-2xl border border-black/10 bg-white/60 px-4 py-3"
          max={props.maxGuests}
          min={1}
          type="number"
          value={guestCount}
          onChange={(event) => setGuestCount(Number(event.target.value))}
        />
      </div>

      <Button
        className="mt-5 w-full"
        disabled={bookingMutation.isPending}
        onClick={() =>
          bookingMutation.mutate({
            listingId: props.listingId,
            checkIn,
            checkOut,
            guestCount,
          })
        }
      >
        {bookingMutation.isPending ? "Submitting..." : "Request to book"}
      </Button>

      {bookingMutation.data ? (
        <div className="mt-4 rounded-2xl bg-tide/10 p-4 text-sm text-tide">
          Booking {bookingMutation.data.data.id} is now {bookingMutation.data.data.status}.
        </div>
      ) : null}

      {bookingMutation.error ? (
        <div className="mt-4 rounded-2xl bg-coral/10 p-4 text-sm text-coral">
          {bookingMutation.error.message}
        </div>
      ) : null}
    </aside>
  );
}
