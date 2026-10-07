# Load-Bearing Files

## prisma/schema.prisma
- What it does: Defines the persisted shape of users, listings, bookings, payments, reviews, availability blocks, pricing rules, and audit logs.
- What calls it: `prisma generate`, repositories under `src/repositories/*.ts`, and `prisma/seed.ts`.
- What it calls: PostgreSQL through Prisma schema generation.
- What would break or become insecure if this file were wrong: Booking history, payment linkage, role semantics, and review eligibility would all become inconsistent or impossible to enforce.
- What a junior engineer would likely miswrite here: Keeping only a single `price` field on `Listing` and forgetting that booked totals must remain stable over time.

## src/lib/auth/session.ts
- What it does: Converts request-level session hints into a trusted `SessionUser`.
- What calls it: Protected route handlers such as `src/app/api/bookings/route.ts` and `src/app/api/dashboard/host-bookings/route.ts`.
- What it calls: `src/repositories/userRepository.ts` — `findSessionUserById()`.
- What would break or become insecure if this file were wrong: Every authorization decision could be based on spoofed identity data.
- What a junior engineer would likely miswrite here: Reading a header and never checking whether that user actually exists.

## src/lib/guards/authorization.ts
- What it does: Centralizes role and ownership checks.
- What calls it: `src/services/listingService.ts`, `src/services/bookingService.ts`, and `src/services/reviewService.ts`.
- What it calls: `src/lib/http/errors.ts`.
- What would break or become insecure if this file were wrong: Hosts could act on other hosts' bookings, or guests could pay or cancel another guest's trip.
- What a junior engineer would likely miswrite here: Treating `HOST` as enough permission without also verifying listing ownership.

## src/repositories/bookingRepository.ts
- What it does: Provides booking overlap checks, advisory locking, booking reads/writes, dashboard reads, and payment persistence.
- What calls it: `src/services/bookingService.ts`.
- What it calls: Prisma client methods and a raw Postgres advisory lock query.
- What would break or become insecure if this file were wrong: Concurrent approvals or payments could overbook the same listing.
- What a junior engineer would likely miswrite here: Performing the overlap query outside the same transaction as the update.

## src/services/bookingStateMachine.ts
- What it does: Makes booking workflow transitions explicit.
- What calls it: `src/services/bookingService.ts` and `src/tests/booking-state-transition.test.ts`.
- What it calls: `src/lib/http/errors.ts`.
- What would break or become insecure if this file were wrong: Illegal workflow jumps could bypass host approval or allow repeated cancellation.
- What a junior engineer would likely miswrite here: Encoding transitions ad hoc inside several handlers and losing a single source of truth.

## src/services/bookingService.ts
- What it does: Owns the booking lifecycle, including pricing, overlap protection, approval, payment capture, cancellation/refunds, and audit logging.
- What calls it: `src/app/api/bookings/route.ts`, `src/app/api/bookings/[bookingId]/approve/route.ts`, `src/app/api/bookings/[bookingId]/pay/route.ts`, `src/app/api/bookings/[bookingId]/cancel/route.ts`, `src/app/api/dashboard/host-bookings/route.ts`, and `src/app/api/dashboard/guest-trips/route.ts`.
- What it calls: `src/repositories/bookingRepository.ts`, `src/repositories/listingRepository.ts`, `src/repositories/auditRepository.ts`, `src/lib/pricing/pricingEngine.ts`, `src/services/paymentService.ts`, `src/services/cancellationService.ts`, and `src/services/bookingStateMachine.ts`.
- What would break or become insecure if this file were wrong: Availability, ownership, refund, and payment invariants would all drift in different directions.
- What a junior engineer would likely miswrite here: Checking availability only once at request creation and assuming later approval/payment is safe.

## src/services/listingService.ts
- What it does: Owns listing search, availability shaping, and host listing reads.
- What calls it: `src/app/api/listings/route.ts`, `src/app/api/listings/[listingId]/availability/route.ts`, and `src/app/listings/[listingId]/page.tsx`.
- What it calls: `src/repositories/listingRepository.ts`, `src/lib/pricing/pricingEngine.ts`, and `src/lib/guards/authorization.ts`.
- What would break or become insecure if this file were wrong: Search would show unavailable inventory or quote the wrong total.
- What a junior engineer would likely miswrite here: Treating search as just a repository query and forgetting to enforce booking/block overlap rules.

## src/app/api/listings/route.ts
- What it does: Exposes public listing search and protected listing creation.
- What calls it: `src/hooks/useListings.ts` and any future host-side creation UI.
- What it calls: `src/lib/validation/listingSchemas.ts`, `src/lib/auth/session.ts`, and `src/services/listingService.ts`.
- What would break or become insecure if this file were wrong: The API would accept malformed filters or let anonymous actors create listings.
- What a junior engineer would likely miswrite here: Mixing GET search logic and POST creation logic into one untestable block.

## src/app/api/bookings/[bookingId]/approve/route.ts
- What it does: Turns a host UI action into an approval workflow call.
- What calls it: `src/hooks/useHostInbox.ts` and `src/components/dashboard/host-inbox.tsx`.
- What it calls: `src/lib/auth/session.ts`, `src/lib/validation/bookingSchemas.ts`, `src/services/bookingService.ts`, and `src/lib/http/api.ts`.
- What would break or become insecure if this file were wrong: A malformed or unauthorized approval request could update booking status without workflow safeguards.
- What a junior engineer would likely miswrite here: Changing booking status in the route instead of delegating to the service.

## Senior review table

What a careful reviewer would flag in each load-bearing file today, with evidence. Finding numbers refer to `docs/architecture/README.md`.

| File | Verdict | Evidence | Suggested change |
| --- | --- | --- | --- |
| `prisma/schema.prisma` and the migration | Sound shape, no database-level invariants | No `CHECK` or `EXCLUDE` in `migration.sql`; dates are `TIMESTAMP(3)` (`:61-62`) | Exclusion constraint on approved/paid ranges; `CHECK ("checkOut" > "checkIn")`; consider `DATE` columns for stay dates |
| `src/lib/auth/session.ts` | Demo only | Header wins over everything (`:22-25`) | Replace with a verified session before any real use (F2) |
| `src/lib/guards/authorization.ts` | Correct and small | 3 guards (`:16-40`); role matrix reproduced | Keep; add the HOST-with-guest-id case to tests |
| `src/lib/validation/common.ts` and the two schema files that extend it | **Broken at import** | `ZodEffects` has no `extend`/`partial` (F1, reproduced) | Refine after composing |
| `src/repositories/bookingRepository.ts` | Correct query, weak isolation story | Half-open overlap (`:68-73`); lock (`:45`); `upsertPayment` overwrites (`:107-120`) | Store refunds separately or add `refundedAmountCents` (F5) |
| `src/services/bookingStateMachine.ts` | Correct as a graph | 7 allowed edges of 36 | Add time-aware rules in the service (no cancel after checkout) or a job that sets `COMPLETED` (F6) |
| `src/services/bookingService.ts` | The right structure; four concrete problems | Snapshot before lock (`:143` vs `:151`, F3); provider calls inside the transaction (`:228`, `:306`, F4); host cancel uses guest policy (`:294-303`, F7); blocks not re-checked (`:89-95` only, F10) | Map `P2034` to 409 or retry; move provider calls to an outbox or after commit with an idempotency key; branch refund on `isHostDecision` |
| `src/lib/pricing/pricingEngine.ts` | Integer cents done right; date handling fragile | `checkOut - 24h` loop in local time (`:33-36`, F8, F9) | Treat stay dates as calendar dates (`YYYY-MM-DD`) end to end and reject non-midnight inputs |
| `src/services/cancellationService.ts` | Clear policy table | FLEXIBLE floor of 50 % (`:44`); local-time day count (`:25`) | Return 0 once `daysBeforeCheckIn < 0` if that is the intended policy |
| `src/services/listingService.ts` | Correct filters, scales poorly | Loads every published listing with all bookings and reviews, then filters in memory (`:48-113`) | Push date and price filters into SQL when data grows |
| `src/app/api/listings/route.ts` | Thin and readable, currently down | Imports the broken schema (F1); public `GET` returns host email via the include (F12) | Fix F1; narrow the host `select` |
| `src/app/api/bookings/[bookingId]/approve/route.ts` | Model route | Actor, parse, delegate (`:21-24`) | None beyond F1 |
| `src/lib/http/api.ts` | Good envelope, missing mappings | Only `ZodError` and `AppError` are mapped (`:23-43`) | Map Prisma `P2002`/`P2034` and JSON `SyntaxError` to 409/400 |
