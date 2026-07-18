"use client";

import { useQuery } from "@tanstack/react-query";

import { apiFetch } from "@/lib/http/client";

export type ListingSearchParams = {
  city?: string;
  country?: string;
  guestCount?: number;
  checkIn?: string;
  checkOut?: string;
  minNightlyRateCents?: number;
  maxNightlyRateCents?: number;
};

export type SearchListingResult = {
  id: string;
  title: string;
  city: string;
  country: string;
  description: string;
  baseNightlyRateCents: number;
  cleaningFeeCents: number;
  serviceFeeCents: number;
  heroImageUrl?: string | null;
  averageRating: number | null;
  pricingPreview: {
    nightlyCount: number;
    subtotalCents: number;
    seasonalAdjustmentCents: number;
    cleaningFeeCents: number;
    serviceFeeCents: number;
    totalCents: number;
  } | null;
};

export function useListings(params: ListingSearchParams) {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      query.set(key, String(value));
    }
  });

  return useQuery({
    queryKey: ["listings", params],
    queryFn: () =>
      apiFetch<{ data: SearchListingResult[] }>(`/api/listings?${query.toString()}`),
  });
}
