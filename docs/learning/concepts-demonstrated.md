# Concepts Demonstrated

## Service layer
Where to look: `src/services/bookingService.ts` — `createBookingRequest()`, `approveBooking()`, `payBooking()`, and `cancelBooking()` own business rules instead of route handlers.
Also see: `src/services/listingService.ts` for search and availability logic.
Risk if wrong: Business rules split across routes and components drift apart and become impossible to review.

## Repository pattern
Where to look: `src/repositories/bookingRepository.ts` — `findOverlappingBlockingBooking()` and `updateBooking()` isolate persistence details from the workflow layer.
Also see: `src/repositories/listingRepository.ts` for a read-heavy search query that preloads related data intentionally.
Risk if wrong: Services become tightly coupled to query shape and scatter raw Prisma usage everywhere.

## Zod validation boundary
Where to look: `src/lib/validation/bookingSchemas.ts` — `createBookingSchema` and `src/lib/validation/common.ts` — `dateRangeSchema`.
Also see: `src/app/api/bookings/route.ts` where `.parse()` is called before the service.
Risk if wrong: Invalid dates or malformed payloads make it into pricing and availability logic.

## Auth/session flow
Where to look: `src/lib/auth/session.ts` — `getSessionUser()` resolves and normalizes the actor.
Also see: `src/app/api/session/route.ts` for the public-to-client session envelope.
Risk if wrong: Authorization runs on spoofable transport values instead of trusted user records.

## Role-based access control
Where to look: `src/lib/guards/authorization.ts` — `requireRole()`, `requireOwnershipOrAdmin()`, and `requireGuestBookingActor()`.
Also see: `src/services/bookingService.ts` — `approveBooking()` and `payBooking()` for concrete guard usage.
Risk if wrong: Guests can access host-only flows or hosts can mutate bookings they do not own.

## Status and state transitions
Where to look: `src/services/bookingStateMachine.ts` — `assertBookingTransition()`.
Also see: `src/services/bookingService.ts` where each workflow step validates the transition before updating persistence.
Risk if wrong: The system can skip approval, double-cancel, or otherwise corrupt workflow state.

## Concurrency control
Where to look: `src/repositories/bookingRepository.ts` — `acquireListingLock()` and `findOverlappingBlockingBooking()`.
Also see: `src/services/bookingService.ts` — `approveBooking()` and `payBooking()` which re-read the booking after acquiring the lock (under Serializable isolation that re-read returns the pre-lock snapshot; see the mechanism notes below).
Risk if wrong: Two requests can successfully reserve the same date range.

## Pricing engine
Where to look: `src/lib/pricing/pricingEngine.ts` — `calculateBookingPrice()` applies seasonal rules per night.
Also see: `src/services/listingService.ts` for pricing previews and `src/services/bookingService.ts` for persisted totals.
Risk if wrong: Search quotes and booked totals diverge, creating billing disputes.

## Cancellation policy handling
Where to look: `src/services/cancellationService.ts` — `calculateRefundQuote()`.
Also see: `src/services/bookingService.ts` — `cancelBooking()` which decides when to refund and how to log the outcome.
Risk if wrong: Guests can be over-refunded, under-refunded, or refunded when no captured payment exists.

## Audit logging
Where to look: `src/repositories/auditRepository.ts` — `log()`.
Also see: `src/services/bookingService.ts` and `src/services/reviewService.ts`, which call `log()` inside the same transaction as the state change.
Risk if wrong: Support and incident debugging lose the exact sequence of state changes that led to a problem.

## Mechanism, limit and check for each concept

The sections above say where to look. This part says how each mechanism works, where it stops working, and a check you can run or read to confirm it. Finding numbers (F1 to F12) refer to `docs/architecture/README.md`.

### Concurrency control
- **Mechanism:** a Serializable transaction (`src/services/bookingService.ts:135`, `:191`, `:261`, `:345`), a transaction-scoped advisory lock keyed by `hashtext(listingId)` (`src/repositories/bookingRepository.ts:45`), and an overlap query on `APPROVED`/`PAID` rows (`:57-75`).
- **Limit:** the snapshot is taken before the lock is granted, so the "re-read under the lock" sees stale data and the loser of a race is usually stopped by a serialization failure that comes back as 500, not by the 409 overlap check (F3). Nothing in the database itself forbids overlaps.
- **Check:** in `approveBooking()`, the first database statement is `findById` at `:143`; the lock is at `:151`. Under `READ COMMITTED` the re-read at `:153` would see fresh data, but the code asks for Serializable.

### Status and state transitions
- **Mechanism:** one table of allowed edges (`src/services/bookingStateMachine.ts:15-22`) and one guard (`:24-28`).
- **Limit:** 7 of the 36 status pairs are allowed (counted by running the table). The machine has no notion of time, so `PAID -> CANCELLED` is legal after checkout (F6), and `PAID -> COMPLETED` is legal but never performed.
- **Check:** `node --test` over the copied table printed `allowed edges: 7 of 36 pairs`.

### Pricing engine
- **Mechanism:** integer cents, one loop per night from `checkIn` to `checkOut - 24h` (`src/lib/pricing/pricingEngine.ts:33-36`), percentage rules rounded per night (`:55`), fixed rules added per night (`:58`), and rule windows that include both ends (`isWithinInterval`, `:45-48`).
- **Limit:** nights are local-time calendar days, so the price changes with the server's time zone (F8), and sub-day ranges are priced as whole nights (F9). Rule end dates are inclusive while booking and block end dates are exclusive (`bookingService.ts:36-38`), so a block ending 10-12 frees the night of 10-12 while a rule ending 10-12 still prices it. Search filters on `baseNightlyRateCents`, not on the quoted total (`listingService.ts:95-113`).
- **Check:** the copied engine priced the seeded 2026-05-10 to 05-14 booking at 78,700 cents, exactly the stored `totalCents` (`prisma/seed.ts:81`).

### Cancellation policy handling
- **Mechanism:** `differenceInCalendarDays(checkIn, cancelledAt)` picks a percentage (`src/services/cancellationService.ts:25`, `:41-56`), applied to `subtotal + seasonal + cleaning` and rounded once (`:26-30`). The service fee is always kept (`:36-37`).
- **Limit:** FLEXIBLE never drops below 50 %, even after checkout (F6). The quote ignores who cancels (F7). The result is stored only in audit metadata (F5).
- **Check:** the run produced `MODERATE days=4 pct=0.5 refund=38250` and `MODERATE days=5 pct=1 refund=76500` for the seeded totals.

### Zod validation boundary
- **Mechanism:** `.parse()` in each route; a `ZodError` becomes 400 in `runRoute()` (`src/lib/http/api.ts:23-32`).
- **Limit:** composing a refined schema with `.extend()`/`.partial()` throws at import in Zod 3 (F1), which takes the booking and search routes down. `z.coerce.date()` (`src/lib/validation/common.ts:13`) accepts any timestamp, not just dates.
- **Check:** the copied schema printed `constructor: ZodEffects` and `typeof extend: undefined`.

### Auth/session flow and role-based access control
- **Mechanism:** one function resolves a `SessionUser`; three guard functions compare role and ids.
- **Limit:** the identity comes from a header the client controls (F2). Guards are only called from services, so a new service method that forgets to call one is unprotected; there is no route-level default.
- **Check:** see the computed role matrix in `docs/architecture/auth-and-permissions.md`.

### Audit logging
- **Mechanism:** `auditRepository.log(tx, ...)` with the transaction client, so the audit row commits or rolls back with the change (`src/repositories/auditRepository.ts:17-36`).
- **Limit:** `log()` defaults its `db` argument to the global client (`:18`), so a caller who forgets to pass `tx` gets an audit row outside the transaction. All current callers pass `tx`. Listing creation writes no audit row.
- **Check:** `grep -n "auditRepository.log" src/services/*.ts` lists five calls; each passes `tx` as the first argument.

### Repository pattern and service layer
- **Mechanism:** services take a `DbClient` (`src/lib/db/types.ts:3`) and pass `tx` down so repository reads join the caller's transaction.
- **Limit:** `reviewService.createReview()` does its eligibility reads with the default client, outside its transaction (`src/services/reviewService.ts:26`, `:42`), which is why its duplicate check can race (F11).
- **Check:** compare `findById(bookingId, tx)` in `bookingService.ts:143` with `findById(input.bookingId)` in `reviewService.ts:26`.
