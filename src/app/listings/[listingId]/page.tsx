import { notFound } from "next/navigation";

import { BookingPanel } from "@/components/bookings/booking-panel";
import { formatCurrency, formatDate } from "@/lib/formatters";
import { listingService } from "@/services/listingService";

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ listingId: string }>;
}) {
  const { listingId } = await params;

  try {
    const [listing, calendar] = await Promise.all([
      listingService.getPublicListing(listingId),
      listingService.getAvailabilityCalendar(listingId),
    ]);

    return (
      <div className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="space-y-6">
          <div className="hero-panel rounded-[2rem] p-8 text-white shadow-card">
            <p className="text-sm uppercase tracking-[0.22em] text-white/70">
              Hosted by {listing.host.name}
            </p>
            <h1 className="headline mt-3 text-6xl leading-none">{listing.title}</h1>
            <p className="mt-4 max-w-2xl text-lg text-white/80">
              {listing.city}, {listing.country} • accommodates up to {listing.maxGuests} guests
            </p>
            <p className="mt-6 max-w-3xl text-base leading-8 text-white/80">{listing.description}</p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <article className="glass-card rounded-[1.6rem] p-6 shadow-card">
              <p className="text-xs uppercase tracking-[0.18em] text-ink/45">Pricing rules</p>
              <div className="mt-4 space-y-3">
                {calendar.pricingRules.map((rule) => (
                  <div className="rounded-2xl bg-white/60 p-4" key={rule.id}>
                    <p className="font-semibold text-ink">{rule.label}</p>
                    <p className="text-sm text-ink/60">
                      {formatDate(rule.startDate)} to {formatDate(rule.endDate)}
                    </p>
                    <p className="text-sm text-ink/70">
                      {rule.adjustmentType === "PERCENTAGE"
                        ? `${rule.adjustmentValue}% nightly adjustment`
                        : `${formatCurrency(rule.adjustmentValue)} nightly adjustment`}
                    </p>
                  </div>
                ))}
              </div>
            </article>

            <article className="glass-card rounded-[1.6rem] p-6 shadow-card">
              <p className="text-xs uppercase tracking-[0.18em] text-ink/45">Blocked ranges</p>
              <div className="mt-4 space-y-3">
                {calendar.blockedRanges.length === 0 ? (
                  <div className="rounded-2xl bg-white/60 p-4 text-sm text-ink/60">
                    No current blocks or reserved stays.
                  </div>
                ) : (
                  calendar.blockedRanges.map((range) => (
                    <div className="rounded-2xl bg-white/60 p-4" key={range.id}>
                      <p className="font-semibold text-ink">{range.source}</p>
                      <p className="text-sm text-ink/60">
                        {formatDate(range.startDate)} to {formatDate(range.endDate)}
                      </p>
                      <p className="text-sm text-ink/70">{range.note}</p>
                    </div>
                  ))
                )}
              </div>
            </article>
          </div>

          <article className="glass-card rounded-[1.6rem] p-6 shadow-card">
            <p className="text-xs uppercase tracking-[0.18em] text-ink/45">Recent reviews</p>
            <div className="mt-4 grid gap-3">
              {listing.reviews.length === 0 ? (
                <div className="rounded-2xl bg-white/60 p-4 text-sm text-ink/60">
                  Reviews unlock after completed stays.
                </div>
              ) : (
                listing.reviews.map((review) => (
                  <div className="rounded-2xl bg-white/60 p-4" key={review.id}>
                    <p className="font-semibold text-ink">{review.rating} / 5</p>
                    <p className="mt-2 text-sm leading-6 text-ink/70">{review.body}</p>
                  </div>
                ))
              )}
            </div>
          </article>
        </section>

        <div className="xl:pt-10">
          <BookingPanel
            baseNightlyRateCents={listing.baseNightlyRateCents}
            cleaningFeeCents={listing.cleaningFeeCents}
            listingId={listing.id}
            maxGuests={listing.maxGuests}
            serviceFeeCents={listing.serviceFeeCents}
          />
        </div>
      </div>
    );
  } catch {
    notFound();
  }
}
