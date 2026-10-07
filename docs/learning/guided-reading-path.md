# Guided Reading Path

## Step 1 — prisma/schema.prisma
**Why read this:** It defines the system vocabulary before any service code exists.
**What to look for:** `Booking`, `Payment`, `Review`, and `AuditLog` all exist because bookings are more than rows; they are workflows with money and traceability.
**What to trace:** `src/repositories/listingRepository.ts`, `src/repositories/bookingRepository.ts`, and `src/repositories/reviewRepository.ts` all issue queries against these models.
**What a junior would likely miss:** Storing booking totals on `Booking` is a historical correctness decision, not duplicate data.

## Step 2 — src/lib/auth/session.ts
**Why read this:** Every privileged request starts here.
**What to look for:** `getSessionUser()` resolves the actor from header, cookie, or env and then loads a real user record.
**What to trace:** Called by `src/app/api/bookings/route.ts`, `src/app/api/listings/route.ts`, `src/app/api/dashboard/host-bookings/route.ts`, and `src/app/api/dashboard/guest-trips/route.ts`; it calls `src/repositories/userRepository.ts`.
**What a junior would likely miss:** The transport value is not the trusted identity; the loaded user is.

## Step 3 — src/lib/guards/authorization.ts
**Why read this:** This is where coarse role checks and ownership checks are made explicit.
**What to look for:** The difference between `requireRole()`, `requireOwnershipOrAdmin()`, and `requireGuestBookingActor()`.
**What to trace:** Called by `src/services/listingService.ts`, `src/services/bookingService.ts`, and `src/services/reviewService.ts`; it calls only error types in `src/lib/http/errors.ts`.
**What a junior would likely miss:** Ownership rules and role rules are different and both matter.

## Step 4 — src/lib/validation/bookingSchemas.ts
**Why read this:** It shows the first trust boundary for booking writes.
**What to look for:** `createBookingSchema` is only about payload shape and date ordering, not workflow legality.
**What to trace:** Used by `src/app/api/bookings/route.ts`, `src/app/api/bookings/[bookingId]/approve/route.ts`, `src/app/api/bookings/[bookingId]/pay/route.ts`, and `src/app/api/bookings/[bookingId]/cancel/route.ts`; it calls `src/lib/validation/common.ts`.
**What a junior would likely miss:** Passing schema validation does not mean the booking is valid to approve or pay.

## Step 5 — src/services/bookingStateMachine.ts
**Why read this:** It isolates the allowed status graph in one place.
**What to look for:** `assertBookingTransition()` rejects illegal jumps like `REQUESTED -> PAID`.
**What to trace:** Called by `src/services/bookingService.ts`; exercised in `src/tests/booking-state-transition.test.ts`.
**What a junior would likely miss:** State machines become easier to reason about when they are data plus one guard function instead of scattered conditionals.

## Step 6 — src/repositories/listingRepository.ts
**Why read this:** It shows what the service layer needs from listing reads to reason about availability and pricing.
**What to look for:** `listingCalendarInclude` preloads host, pricing rules, blocks, bookings, and reviews together.
**What to trace:** Called by `src/services/listingService.ts` and `src/services/bookingService.ts`; it calls the Prisma client in `src/lib/db/prisma.ts`.
**What a junior would likely miss:** A “simple search” query becomes incorrect fast if you forget the relations needed for availability logic.

## Step 7 — src/lib/pricing/pricingEngine.ts
**Why read this:** It shows the pricing logic separated from HTTP and persistence.
**What to look for:** `calculateBookingPrice()` iterates one night at a time and applies each matching seasonal rule.
**What to trace:** Called by `src/services/listingService.ts` and `src/services/bookingService.ts`; it consumes `SeasonalPricingRule[]` loaded by `src/repositories/listingRepository.ts`.
**What a junior would likely miss:** Per-night pricing is a design choice that keeps future pricing changes localized.

## Step 8 — src/repositories/bookingRepository.ts
**Why read this:** This file translates booking workflow needs into concrete database operations.
**What to look for:** `acquireListingLock()`, `findOverlappingBlockingBooking()`, and `upsertPayment()`.
**What to trace:** Called heavily by `src/services/bookingService.ts`; it calls Prisma plus the raw Postgres advisory lock query.
**What a junior would likely miss:** The overlap query is only safe because the service calls it inside the same transaction as the write.

## Step 9 — src/services/bookingService.ts
**Why read this:** It is the most load-bearing workflow file in the project.
**What to look for:** `createBookingRequest()`, `approveBooking()`, `payBooking()`, and `cancelBooking()` each combine auth, workflow guards, transaction scope, repository calls, and audit logging.
**What to trace:** Called by booking and dashboard route files under `src/app/api/**`; it calls repositories, `src/services/bookingStateMachine.ts`, `src/services/paymentService.ts`, and `src/services/cancellationService.ts`.
**What a junior would likely miss:** Availability is checked multiple times because workflow stages race with each other.

## Step 10 — src/app/api/bookings/[bookingId]/approve/route.ts
**Why read this:** It is a compact example of a good route handler.
**What to look for:** Resolve actor, parse body, pass control to a service, and let `runRoute()` normalize failures.
**What to trace:** Called by `src/hooks/useHostInbox.ts`; it calls `src/lib/auth/session.ts`, `src/lib/validation/bookingSchemas.ts`, and `src/services/bookingService.ts`.
**What a junior would likely miss:** Thin routes are a feature; if the route starts owning business logic, the architecture is drifting.

## Step 11 — src/services/reviewService.ts
**Why read this:** It shows how “simple CRUD” becomes workflow-aware when tied to bookings.
**What to look for:** `createReview()` checks guest ownership, booking status, checkout timing, duplicate review protection, and audit logging.
**What to trace:** Called by `src/app/api/reviews/route.ts`; it calls `src/repositories/bookingRepository.ts`, `src/repositories/reviewRepository.ts`, and `src/repositories/auditRepository.ts`.
**What a junior would likely miss:** Review systems are trust systems, so they need strong eligibility rules.

## Step 12 — src/tests/auth-permission-enforcement.test.ts
**Why read this:** It shows how to pin an architectural guarantee with a focused test.
**What to look for:** The test exercises the host inbox route and proves that a guest actor is rejected before host-scoped reads happen.
**What to trace:** Calls `src/app/api/dashboard/host-bookings/route.ts`; that route calls `src/services/bookingService.ts` which calls `src/lib/guards/authorization.ts`.
**What a junior would likely miss:** Good tests lock down where a request is rejected, not just that “something failed.”

## Corrections to the steps above

- **Step 2:** `src/app/api/listings/route.ts` calls `getSessionUser()` only in `POST` (`:31`); search (`GET`, `:19-27`) is public. And the "transport value is not the trusted identity" point is weaker than it sounds: any client can send any user id in `x-demo-user-id` (`src/lib/auth/session.ts:23`).
- **Step 4:** the schema file cannot be imported at all today; `dateRangeSchema.extend` is not a function in Zod 3 (finding F1 in `docs/architecture/README.md`). Read it as an example of the bug, then read `src/lib/validation/common.ts:16-24` to see why.
- **Step 9:** "Availability is checked multiple times" is true for bookings. Availability blocks are checked once, at request time (`src/services/bookingService.ts:89-95`).

## Goal and Check ladder

Work through these in order. Each Check is something you can confirm by reading the cited lines or running a copied function with `node`.

1. **Goal:** name the six booking statuses and which ones block inventory.
   **Check:** `prisma/schema.prisma:36-43`; only `APPROVED` and `PAID` block (`src/repositories/bookingRepository.ts:40`). `REQUESTED` does not, so several guests can request the same dates.
2. **Goal:** explain why `2026-10-10` to `2026-10-12` and `2026-10-12` to `2026-10-14` do not conflict.
   **Check:** `bookingRepository.ts:68-73` uses strict `lt`/`gt`; the copied `overlaps()` printed `false` for those ranges.
3. **Goal:** say which transaction statement takes the snapshot in `approveBooking()`.
   **Check:** `bookingService.ts:143`, before the lock at `:151`. Then explain why the re-read at `:153` cannot see a commit that happened while waiting.
4. **Goal:** list every external side effect inside a transaction.
   **Check:** `capturePayment` (`:228-232`) and `refundPayment` (`:306-309`). Nothing else leaves the process.
5. **Goal:** compute the seeded booking's refund if the guest cancels five calendar days before check-in.
   **Check:** MODERATE at 5 days is 100 % of `72,000 + 0 + 4,500` = 76,500 cents; 2,200 is kept (`src/services/cancellationService.ts:26-37`, `:45-50`). Then notice that the seed has no `Payment` row, so the real code refunds nothing (`bookingService.ts:294`).
6. **Goal:** predict the HTTP status for a malformed JSON body on `POST /api/reviews`.
   **Check:** `await request.json()` throws a `SyntaxError` at `src/app/api/reviews/route.ts:19`, which is neither `ZodError` nor `AppError`, so 500 (`src/lib/http/api.ts:45-53`).
7. **Goal:** find every role that can approve a booking.
   **Check:** the listing's host and any admin (`src/lib/guards/authorization.ts:22-30`).
8. **Goal:** find where `COMPLETED` is set.
   **Check:** nowhere. `grep -rn COMPLETED src` shows only the state machine and the review service.
9. **Goal:** fix F1 on paper.
   **Check:** your version calls `.refine()` last, after `.extend()` or `.partial()`, and keeps the `path: ["checkOut"]` so the error still points at the right field.
10. **Goal:** write the exclusion constraint that would make the database enforce no-overlap.
    **Check:** it uses `EXCLUDE USING gist ("listingId" WITH =, tsrange("checkIn", "checkOut", '[)') WITH &&) WHERE (status IN ('APPROVED','PAID'))`, requires `btree_gist`, and uses `tsrange` because the columns are `TIMESTAMP(3)` without time zone (`prisma/migrations/0001_init/migration.sql:61-62`).
