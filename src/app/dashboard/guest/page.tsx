import { GuestTrips } from "@/components/dashboard/guest-trips";

export default function GuestDashboardPage() {
  return (
    <div className="space-y-6">
      <section className="hero-panel rounded-[2rem] p-8 text-white shadow-card">
        <p className="text-sm uppercase tracking-[0.22em] text-white/70">Guest operations</p>
        <h1 className="headline mt-3 text-6xl leading-none">Request, pay, and cancel from one trip view.</h1>
        <p className="mt-4 max-w-3xl text-base leading-8 text-white/80">
          Payment is mocked, but the workflow and refund calculations are owned by the same booking
          service that protects inventory integrity.
        </p>
      </section>
      <GuestTrips />
    </div>
  );
}
