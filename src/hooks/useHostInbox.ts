"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiFetch } from "@/lib/http/client";

export type DashboardBooking = {
  id: string;
  status: string;
  checkIn: string;
  checkOut: string;
  totalCents: number;
  listing: {
    id: string;
    title: string;
    city: string;
    country: string;
    host: {
      id: string;
      name: string;
    };
  };
  guest: {
    id: string;
    name: string;
    email: string;
  };
  payment: {
    id: string;
    status: string;
  } | null;
};

export function useHostInbox() {
  return useQuery({
    queryKey: ["host-bookings"],
    queryFn: () => apiFetch<{ data: DashboardBooking[] }>("/api/dashboard/host-bookings"),
  });
}

export function useApproveBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bookingId: string) =>
      apiFetch<{ data: { id: string; status: string } }>(`/api/bookings/${bookingId}/approve`, {
        method: "POST",
        body: JSON.stringify({ approved: true }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["host-bookings"] });
    },
  });
}

export function useCancelBooking() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { bookingId: string; reason: string }) =>
      apiFetch<{ data: { booking: { id: string; status: string } } }>(
        `/api/bookings/${payload.bookingId}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({ reason: payload.reason }),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["host-bookings"] });
      queryClient.invalidateQueries({ queryKey: ["guest-trips"] });
    },
  });
}
