# StayBound Architecture

StayBound is a Next.js App Router application for searching listings, requesting bookings, approving stays, capturing mock payments, applying cancellation policies, and creating post-stay reviews. The backend is intentionally service-led: route handlers in `src/app/api/**/route.ts` validate input and resolve the actor, services in `src/services/*.ts` own workflow rules, and repositories in `src/repositories/*.ts` own Prisma access.

The stack stays close to the requested default: `Next.js + React + TypeScript + PostgreSQL + Prisma + Tailwind + Zod + React Query + REST`. Prisma was chosen over Drizzle because `src/services/bookingService.ts` relies on explicit transactions, relational includes, and a readable generated client while teaching service/repository boundaries. REST was chosen over tRPC because route-by-route files such as `src/app/api/bookings/route.ts` and `src/app/api/bookings/[bookingId]/approve/route.ts` make validation, auth, and lifecycle tracing easier for a learning-oriented codebase.

Multi-tenancy is intentionally not included. The current domain is a consumer marketplace, and the main isolation boundary is actor ownership, enforced in `src/services/bookingService.ts`, `src/services/reviewService.ts`, and `src/repositories/bookingRepository.ts`. The file `docs/architecture/auth-and-permissions.md` calls out what would need to change to introduce tenant scoping later.

## Folder map

- `src/app`
  The Next.js entrypoints. Examples: `src/app/page.tsx` renders the search shell, `src/app/listings/[listingId]/page.tsx` renders a listing detail page, and `src/app/api/bookings/route.ts` is the booking creation API boundary.
- `src/components`
  Thin UI pieces. `src/components/listings/listing-search.tsx` fires search queries, `src/components/bookings/booking-panel.tsx` posts booking requests, and `src/components/dashboard/host-inbox.tsx` triggers host approval and cancellation actions.
- `src/hooks`
  React Query wrappers over REST APIs. `src/hooks/useListings.ts` calls `GET /api/listings`, `src/hooks/useCreateBooking.ts` posts to `POST /api/bookings`, and `src/hooks/useHostInbox.ts`/`src/hooks/useGuestTrips.ts` read dashboard data.
- `src/lib`
  Shared boundaries and cross-cutting concerns. `src/lib/auth/session.ts` resolves the actor, `src/lib/guards/authorization.ts` centralizes permission checks, `src/lib/validation/*.ts` defines Zod schemas, and `src/lib/pricing/pricingEngine.ts` calculates booking totals.
- `src/services`
  Business logic owners. `src/services/listingService.ts` handles search and availability shaping, `src/services/bookingService.ts` owns the booking lifecycle, `src/services/bookingStateMachine.ts` defines valid status transitions, and `src/services/reviewService.ts` enforces post-stay review rules.
- `src/repositories`
  Database access only. `src/repositories/listingRepository.ts` performs listing reads with calendar relations, `src/repositories/bookingRepository.ts` performs overlap checks and payment writes, and `src/repositories/auditRepository.ts` keeps audit logs in the same transaction as workflow changes.
- `prisma`
  Data model and database bootstrap. `prisma/schema.prisma` defines the domain model, `prisma/migrations/0001_init/migration.sql` defines the initial PostgreSQL schema, and `prisma/seed.ts` creates demo users and seed data.
- `src/tests`
  Purposeful tests around invariants. `src/tests/auth-permission-enforcement.test.ts` guards host-route authorization and `src/tests/data-isolation.test.ts` guards owner scoping.

## How to run it (from `package.json`)

There is no README or `.env.example` at the repo root, so this is the minimum, read from the code:

| Script | Command | Notes |
| --- | --- | --- |
| `prisma:migrate` | `prisma migrate dev` | Needs `DATABASE_URL` (`prisma/schema.prisma:13-16`) pointing at PostgreSQL. The advisory lock in `src/repositories/bookingRepository.ts:45` is Postgres-only. |
| `prisma:seed` | `tsx prisma/seed.ts` | Creates three users with fixed ids `guest-demo`, `host-demo`, `admin-demo` (`prisma/seed.ts:13-19`), one published listing `listing-ocean-cabin` (MODERATE policy, 18,000 cents a night, `:22-40`), two seasonal rules (`:42-64`) and one `PAID` booking for 2026-05-10 to 2026-05-14 (`:66-85`). It creates **no** `Payment`, `AvailabilityBlock` or `Review` rows. |
| `dev` | `next dev` | Set `DEMO_DEFAULT_USER_ID` (for example `guest-demo`) or every protected route returns 401 (`src/lib/auth/session.ts:22-29`). |
| `test` | `vitest run` | Four files, one `it` each. One of them cannot currently load (finding F1). |

Switching users in the browser means changing `DEMO_DEFAULT_USER_ID` and restarting, or sending an `x-demo-user-id` header from a tool such as curl. Nothing in the code sets the `demo_user_id` cookie; it is only read.

## Implemented vs implied

Each row was checked against the source. "Implied" means the docs, comments or schema suggest it.

| Capability | Status | Evidence |
| --- | --- | --- |
| Booking request, approve, pay, cancel/reject workflow | **Implemented**, but the routes cannot load today (F1) | `src/services/bookingService.ts:51-348` |
| Double-booking protection | **Implemented in application code only.** Serializable transaction plus a per-listing `pg_advisory_xact_lock`, plus an overlap query on `APPROVED`/`PAID` rows. There is no exclusion constraint, no `CHECK` constraint and no unique index on dates in the migration | `bookingService.ts:61-137`, `bookingRepository.ts:40-76`; `grep -n "CHECK\|EXCLUDE" prisma/migrations/0001_init/migration.sql` finds nothing |
| Half-open date ranges (back-to-back stays allowed) | **Implemented** | `checkIn < other.checkOut && checkOut > other.checkIn`, `bookingRepository.ts:68-73` and `bookingService.ts:36-38` |
| Money as integer cents | **Implemented** | Every money column is `Int` (`prisma/schema.prisma:89-91,143-147,169`); the only rounding is `Math.round` in `pricingEngine.ts:55` and `cancellationService.ts:30` |
| Timezone-safe dates | **No.** Request dates are UTC midnights; nights, "today" and refund days are computed in the server's local time zone (F8) | `src/lib/validation/common.ts:13`, `bookingService.ts:57`, `pricingEngine.ts:33-36`, `cancellationService.ts:25` |
| Real authentication | **No.** The caller chooses their identity with a header (F2) | `src/lib/auth/session.ts:22-25` |
| Payment provider | **Mock.** Returns a fixed reference `mock_cap_<bookingId>` | `src/services/paymentService.ts:11-34` |
| Partial refunds recorded | **No.** `Payment` is marked `REFUNDED` with the original amount (F5) | `bookingService.ts:311-317` |
| `COMPLETED` bookings | **Implied only.** Legal in the state machine, read by the review service, but nothing ever writes it | `bookingStateMachine.ts:19`, `reviewService.ts:34` |
| Availability blocks | **Read only.** Checked at request time and in search, but no API or seed creates them | `bookingService.ts:89-95`, `listingService.ts:62-64` |
| Listing archiving, payment `INITIATED`/`VOIDED` | **Enum values only**, never written | `prisma/schema.prisma:27,56,59` |
| Audit log | **Implemented** for booking, payment and review writes, inside the same transaction. Listing creation is not audited | `auditRepository.ts:17-36`, `listingService.ts:24-27` |

## Verified findings

"Reproduced" means the code was copied into a plain Node script and run with `node --test` (the scripts and their output are described in `docs/learning/testing-rationale.md`). "Traced" means it was followed by hand through the source; showing it end to end needs PostgreSQL and a running Next.js server.

- **F1. The booking and listing-search schemas throw when their modules load (Reproduced).** `dateRangeSchema` is `z.object(...).refine(...)` (`src/lib/validation/common.ts:16-24`). In Zod 3, `.refine()` returns a `ZodEffects`, which has no `.extend()` or `.partial()`. `createBookingSchema = dateRangeSchema.extend(...)` (`src/lib/validation/bookingSchemas.ts:15`) and `searchListingsSchema = dateRangeSchema.partial()` (`src/lib/validation/listingSchemas.ts:29-30`) therefore throw `TypeError: dateRangeSchema.extend is not a function` / `...partial is not a function` (run against zod 3.25.76; `package.json` asks for `^3.24.2`). Every module that imports those files fails: `POST /api/bookings`, the approve, pay and cancel routes (all four import `bookingSchemas.ts`), `GET`/`POST /api/listings`, and `src/tests/validation-boundary.test.ts`. The dashboards, session, review and availability routes do not import them and still work. The usual fix is to build the plain object first, extend it, and only then call `.refine()`.
- **F2. Identity is whatever the caller says it is (Traced).** `getSessionUser()` takes the user id from the `x-demo-user-id` request header first, then the `demo_user_id` cookie, then `DEMO_DEFAULT_USER_ID` (`src/lib/auth/session.ts:22-25`), and only checks that the id exists (`:31-35`). The seeded ids are fixed strings (`prisma/seed.ts:15-17`), so `x-demo-user-id: admin-demo` is a full admin session. This is acceptable for a demo but it is not an authentication boundary; see `auth-and-permissions.md`.
- **F3. The lock does not refresh what a Serializable transaction sees, so a losing race can surface as HTTP 500 (Traced).** In PostgreSQL a Serializable transaction takes its snapshot at its first statement. In `approveBooking()` that is the `findById` at `bookingService.ts:143`, which runs *before* the advisory lock at `:151`; in `createBookingRequest()` it is the lock statement itself (`:63`), whose snapshot is taken before the wait. The "re-read under the lock" at `:153`, `:209` and `:279` therefore returns the same snapshot as before the wait, not the other transaction's committed change. Overbooking is still prevented, because Serializable detects the read/write conflict, but the losing transaction then fails with a serialization error (SQLSTATE 40001, Prisma `P2034`). That is not an `AppError`, so `runRoute()` returns `500 INTERNAL_SERVER_ERROR` (`src/lib/http/api.ts:45-53`) instead of the intended `409 CONFLICT`. Which one a client sees depends on timing. There is no retry loop.
- **F4. Money moves inside the database transaction (Traced).** `paymentService.capturePayment()` runs at `bookingService.ts:228-232` and `refundPayment()` at `:306-309`, both inside the open transaction. If anything after them fails (the serialization error in F3, the payment upsert, the audit insert), the database rolls back but a real provider would already have charged or refunded the card. The provider reference is the deterministic `mock_cap_${bookingId}` (`paymentService.ts:14`) and there is no idempotency key.
- **F5. Partial refunds are indistinguishable from full refunds (Traced).** After a refund, the `Payment` row is upserted with `status: "REFUNDED"` and `amountCents: lockedBooking.payment.amountCents`, the original captured amount (`bookingService.ts:311-317`). The refunded amount only exists in the audit log's `refundQuote` metadata (`:333-336`). If the policy yields a zero refund, the `Payment` stays `CAPTURED` while the booking becomes `CANCELLED` (`:305`).
- **F6. A paid stay can be cancelled after it happened, and FLEXIBLE still refunds half (Reproduced).** `PAID -> CANCELLED` has no date guard (`bookingStateMachine.ts:19`; `cancelBooking()` never compares `checkIn` or `checkOut` with now). For FLEXIBLE, `getRefundPercentage()` returns `0.5` for any `daysBeforeCheckIn < 1`, including negative values (`cancellationService.ts:44`): the run gave `FLEXIBLE days=-1 pct=0.5 refund=38250`. Because `COMPLETED` is never written, every past paid stay stays cancellable.
- **F7. A host cancelling a paid booking penalises the guest (Traced).** The refund branch (`bookingService.ts:294-319`) applies the listing's policy regardless of who cancels. A host cancelling a STRICT booking six days out refunds 0 (the run gave `STRICT days=6 pct=0 refund=0`).
- **F8. Results depend on the server's time zone (Reproduced, with date-fns stand-ins).** `<input type="date">` sends `"2026-10-10"`, which `z.coerce.date()` turns into `2026-10-10T00:00:00.000Z` (run output). `startOfDay`, `eachDayOfInterval` and `differenceInCalendarDays` then work in local time. Running the copied code with `TZ=America/Los_Angeles` instead of `TZ=UTC`: (a) a check-in dated today is rejected as past (`bookingService.ts:57`); (b) the seeded summer rule prices a 2026-06-01 to 06-04 stay at 67,180 cents instead of 70,420, because the first local "night" falls on May 31; (c) a MODERATE cancellation five calendar days out counts as four, refunding 38,250 instead of 76,500 cents.
- **F9. Nights are counted from `checkOut - 24h`, not from dates (Reproduced, with stand-ins).** `pricingEngine.ts:33-36` iterates days from `checkIn` to `checkOut - 24 hours`. Since the API accepts full timestamps, a 5-hour range (`2026-10-10T15:00Z` to `T20:00Z`) passes validation and is priced as **2 nights** (42,700 cents), because `eachDayOfInterval` reverses an inverted interval rather than returning nothing. Local-midnight inputs across the US spring-forward date (2026-03-07 to 03-09 under Los Angeles time) are priced as 1 night.
- **F10. Availability blocks are only checked when a request is created (Traced).** `createBookingRequest()` checks blocks at `bookingService.ts:89-95`; `approveBooking()` and `payBooking()` re-check only bookings. There is no code that creates blocks today, so this is latent.
- **F11. Concurrent duplicate reviews return 500 (Traced).** `createReview()` checks for an existing review at `reviewService.ts:42-46`, outside any transaction, then inserts at `:48-56`. Two simultaneous requests can both pass the check; the `@unique` on `Review.bookingId` (`prisma/schema.prisma:180`) rejects the second insert with Prisma `P2002`, which `runRoute()` maps to 500.
- **F12. Public listing reads include the host's email (Traced).** `listingCalendarInclude` selects `host.email` (`src/repositories/listingRepository.ts:17-24`) and is used by the unauthenticated search (`src/app/api/listings/route.ts:19-27`, once F1 is fixed) and by `getPublicListing()`.

## About these docs

This revision corrected wrong claims in place (the Payment cardinality in the ER diagram, the "trusted boundary" wording in the auth doc, the order of the payment flow, and the "returns 200/400" lines for routes that cannot load) and appended verified material to every file. The architecture and learning docs went from 5,827 to about 13,300 words (about 2.3x). The source is about 3,260 lines of TypeScript, Prisma and SQL, with four one-assertion tests, so a larger expansion would have meant padding or speculation; it was capped here on purpose. Date-dependent checks used hand-written stand-ins for four date-fns helpers because date-fns is not installed on the machine that ran them; those results are labelled.
