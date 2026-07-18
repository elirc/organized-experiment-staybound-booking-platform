"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/http/client";
import type { DashboardBooking } from "@/hooks/useHostInbox";

export function useGuestTrips() {
  return useQuery({
    queryKey: ["guest-trips"],
    queryFn: () => apiFetch<{ data: DashboardBooking[] }>("/api/dashboard/guest-trips"),
  });
}

export function usePayBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { bookingId: string; paymentMethodToken: string }) =>
      apiFetch<{ data: { id: string; status: string } }>(`/api/bookings/${payload.bookingId}/pay`, {
        method: "POST",
        body: JSON.stringify({ paymentMethodToken: payload.paymentMethodToken }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["guest-trips"] });
      queryClient.invalidateQueries({ queryKey: ["host-bookings"] });
    },
  });
}
