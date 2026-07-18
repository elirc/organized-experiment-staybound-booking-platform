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
