"use client";

import Link from "next/link";
import { startTransition, useDeferredValue, useState } from "react";

import { useListings, type ListingSearchParams } from "@/hooks/useListings";
import { useSession } from "@/hooks/useSession";
import { formatCurrency } from "@/lib/formatters";
import { Button } from "@/components/ui/button";

type SearchFormState = {
  city: string;
  country: string;
  checkIn: string;
  checkOut: string;
  guestCount: string;
};

export function ListingSearch() {
  const [form, setForm] = useState<SearchFormState>({
    city: "Santa Cruz",
    country: "USA",
    checkIn: "",
    checkOut: "",
    guestCount: "2",
  });
  const [filters, setFilters] = useState<ListingSearchParams>({
    city: "Santa Cruz",
    country: "USA",
    guestCount: 2,
  });
  const deferredFilters = useDeferredValue(filters);
  const listingsQuery = useListings(deferredFilters);
  const sessionQuery = useSession();

  function submitSearch() {
    startTransition(() => {
      setFilters({
        city: form.city || undefined,
        country: form.country || undefined,
        checkIn: form.checkIn || undefined,
        checkOut: form.checkOut || undefined,
        guestCount: form.guestCount ? Number(form.guestCount) : undefined,
      });
    });
  }

  return (
    <div className="space-y-10">
      <section className="hero-panel fade-up overflow-hidden rounded-[2rem] p-8 text-white shadow-card md:p-12">
        <div className="grid gap-10 md:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-5">
            <p className="text-sm uppercase tracking-[0.28em] text-white/70">
              Backend-first booking platform
            </p>
            <h1 className="headline max-w-3xl text-5xl leading-none md:text-7xl">
              Availability, pricing, approvals, and payment flow in one realistic codebase.
            </h1>
            <p className="max-w-2xl text-base leading-7 text-white/80 md:text-lg">
              Search listings, request date ranges, prevent double booking, and trace every request
              through services, repositories, validation, and role checks.
            </p>
            <div className="rounded-3xl border border-white/15 bg-white/10 p-4 text-sm text-white/80">
              Session actor:{" "}
              <span className="font-semibold text-white">
                {sessionQuery.data?.data.name ?? "Configure DEMO_DEFAULT_USER_ID"}
              </span>
              {sessionQuery.data?.data.role ? ` (${sessionQuery.data.data.role})` : ""}
            </div>
          </div>
          <div className="glass-card rounded-[1.75rem] p-5 text-ink">
            <p className="text-xs uppercase tracking-[0.2em] text-ink/55">Search listings</p>
            <div className="mt-4 grid gap-3">
              <input
                className="rounded-2xl border border-black/10 bg-white/60 px-4 py-3"
                placeholder="City"
                value={form.city}
                onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))}
              />
              <input
                className="rounded-2xl border border-black/10 bg-white/60 px-4 py-3"
                placeholder="Country"
                value={form.country}
                onChange={(event) =>
                  setForm((current) => ({ ...current, country: event.target.value }))
                }
              />
              <div className="grid gap-3 md:grid-cols-2">
                <input
                  className="rounded-2xl border border-black/10 bg-white/60 px-4 py-3"
                  type="date"
                  value={form.checkIn}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, checkIn: event.target.value }))
                  }
                />
                <input
                  className="rounded-2xl border border-black/10 bg-white/60 px-4 py-3"
                  type="date"
                  value={form.checkOut}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, checkOut: event.target.value }))
                  }
                />
              </div>
              <input
                className="rounded-2xl border border-black/10 bg-white/60 px-4 py-3"
                min={1}
                type="number"
                value={form.guestCount}
                onChange={(event) =>
                  setForm((current) => ({ ...current, guestCount: event.target.value }))
                }
              />
              <Button className="mt-2" onClick={submitSearch}>
                Search availability
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-6">
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-ink/45">Results</p>
            <h2 className="headline text-4xl text-ink">Listings ready for review</h2>
          </div>
          <p className="text-sm text-ink/60">
            {listingsQuery.isLoading
              ? "Loading..."
              : `${listingsQuery.data?.data.length ?? 0} listing(s) matched`}
          </p>
        </div>

        {listingsQuery.isError ? (
          <div className="glass-card rounded-3xl p-6 text-sm text-coral">
            {listingsQuery.error.message}
          </div>
        ) : null}

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {listingsQuery.data?.data.map((listing) => (
            <article
              className="glass-card fade-up overflow-hidden rounded-[1.75rem] p-5 shadow-card"
              key={listing.id}
            >
              <div className="h-44 rounded-[1.4rem] bg-gradient-to-br from-tide via-[#3e7c76] to-sand" />
              <div className="mt-5 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="headline text-3xl text-ink">{listing.title}</p>
                    <p className="text-sm text-ink/60">
                      {listing.city}, {listing.country}
                    </p>
                  </div>
                  <p className="rounded-full bg-tide/10 px-3 py-1 text-xs font-semibold text-tide">
                    {listing.averageRating ? `${listing.averageRating} stars` : "New"}
                  </p>
                </div>
                <p className="text-sm leading-6 text-ink/75">{listing.description}</p>
                <div className="rounded-3xl bg-white/65 p-4">
                  <p className="text-xs uppercase tracking-[0.16em] text-ink/40">Pricing</p>
                  <p className="mt-2 text-xl font-semibold text-ink">
                    {listing.pricingPreview
                      ? `${formatCurrency(listing.pricingPreview.totalCents)} total`
                      : `${formatCurrency(listing.baseNightlyRateCents)} per night`}
                  </p>
                  <p className="text-sm text-ink/55">
                    {listing.pricingPreview
                      ? `${listing.pricingPreview.nightlyCount} nights including fees and seasonal rules`
                      : "Exact quote appears after dates are selected"}
                  </p>
                </div>
                <Link
                  className="inline-flex items-center rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white"
                  href={`/listings/${listing.id}`}
                >
                  View listing
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
