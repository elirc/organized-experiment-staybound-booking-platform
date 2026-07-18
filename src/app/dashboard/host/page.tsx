import { HostInbox } from "@/components/dashboard/host-inbox";

export default function HostDashboardPage() {
  return (
    <div className="space-y-6">
      <section className="hero-panel rounded-[2rem] p-8 text-white shadow-card">
        <p className="text-sm uppercase tracking-[0.22em] text-white/70">Host operations</p>
        <h1 className="headline mt-3 text-6xl leading-none">Approve requests without overbooking.</h1>
        <p className="mt-4 max-w-3xl text-base leading-8 text-white/80">
          The action buttons here call API routes that re-check availability under a transaction and
          PostgreSQL advisory lock before moving status forward.
        </p>
      </section>
      <HostInbox />
    </div>
  );
}
