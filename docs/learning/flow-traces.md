# Flow Traces

## Flow: Search listings with availability and pricing preview
1. `src/components/listings/listing-search.tsx` — `submitSearch()` updates local filters and `useListings()` re-runs.
2. `src/hooks/useListings.ts` — `useListings()` fires `GET /api/listings`.
3. `src/app/api/listings/route.ts` — `GET()` parses query params and calls `searchListingsSchema.parse()`.
4. `src/lib/validation/listingSchemas.ts` — `searchListingsSchema.parse()` coerces `checkIn`, `checkOut`, and numeric filters.
5. `src/services/listingService.ts` — `searchListings()` loads candidates, filters out overlaps, and builds `pricingPreview`.
6. `src/repositories/listingRepository.ts` — `findSearchCandidates()` fetches published listings with related bookings, blocks, pricing rules, and reviews.
7. `src/lib/pricing/pricingEngine.ts` — `calculateBookingPrice()` produces the nightly quote when dates are present.
8. Returns `{ data: SearchListingResult[] }`

## Flow: Create a booking request
1. `src/components/bookings/booking-panel.tsx` — click handler calls `useCreateBooking().mutate(...)`.
2. `src/hooks/useCreateBooking.ts` — mutation posts `POST /api/bookings`.
3. `src/app/api/bookings/route.ts` — `POST()` resolves the actor and validates the payload with `createBookingSchema.parse()`.
4. `src/lib/auth/session.ts` — `getSessionUser()` returns the actor.
5. `src/lib/validation/bookingSchemas.ts` — `createBookingSchema.parse()` enforces shape and date ordering.
6. `src/services/bookingService.ts` — `createBookingRequest()` opens a serializable transaction and coordinates the workflow.
7. `src/repositories/bookingRepository.ts` — `acquireListingLock()` serializes writes for that listing.
8. `src/repositories/listingRepository.ts` — `findPublishedById()` loads the listing with pricing rules and availability blocks.
9. `src/repositories/bookingRepository.ts` — `findOverlappingBlockingBooking()` checks for reserved dates.
10. `src/lib/pricing/pricingEngine.ts` — `calculateBookingPrice()` produces persisted booking totals.
11. `src/repositories/bookingRepository.ts` — `createRequest()` inserts the booking.
12. `src/repositories/auditRepository.ts` — `log()` records `booking.requested`.
13. Returns `{ data: BookingWithRelations }`

## Flow: Approve a booking request under concurrency protection
1. `src/components/dashboard/host-inbox.tsx` — approve button calls `useApproveBooking().mutate(bookingId)`.
2. `src/hooks/useHostInbox.ts` — `useApproveBooking()` posts `POST /api/bookings/[bookingId]/approve`.
3. `src/app/api/bookings/[bookingId]/approve/route.ts` — `POST()` resolves the actor and validates `{ approved: true }`.
4. `src/services/bookingService.ts` — `approveBooking()` loads the booking and checks ownership with `requireOwnershipOrAdmin()`.
5. `src/lib/guards/authorization.ts` — `requireOwnershipOrAdmin()` enforces listing ownership or admin bypass.
6. `src/repositories/bookingRepository.ts` — `acquireListingLock()` serializes this listing's mutation stream.
7. `src/repositories/bookingRepository.ts` — `findById()` re-reads the booking after the lock.
8. `src/services/bookingStateMachine.ts` — `assertBookingTransition()` enforces `REQUESTED -> APPROVED`.
9. `src/repositories/bookingRepository.ts` — `findOverlappingBlockingBooking()` proves no already-approved or paid stay overlaps.
10. `src/repositories/bookingRepository.ts` — `updateBooking()` persists status `APPROVED`.
11. `src/repositories/auditRepository.ts` — `log()` records `booking.approved`.
12. Returns `{ data: BookingWithRelations }`

## Flow: Capture payment for an approved booking
1. `src/components/dashboard/guest-trips.tsx` — pay button calls `usePayBooking().mutate(...)`.
2. `src/hooks/useGuestTrips.ts` — `usePayBooking()` posts `POST /api/bookings/[bookingId]/pay`.
3. `src/app/api/bookings/[bookingId]/pay/route.ts` — `POST()` validates `paymentMethodToken`.
4. `src/services/bookingService.ts` — `payBooking()` starts a serializable transaction, loads the booking inside it, and then checks guest ownership (the transaction opens first, at `bookingService.ts:197`; the guard runs at `:205`).
5. `src/lib/guards/authorization.ts` — `requireGuestBookingActor()` enforces that only the booking guest or admin can pay.
6. `src/repositories/bookingRepository.ts` — `acquireListingLock()` serializes payment against competing inventory mutations.
7. `src/repositories/bookingRepository.ts` — `findById()` re-reads the booking under the lock.
8. `src/services/bookingStateMachine.ts` — `assertBookingTransition()` enforces `APPROVED -> PAID`.
9. `src/repositories/bookingRepository.ts` — `findOverlappingBlockingBooking()` guards against stale approved requests.
10. `src/services/paymentService.ts` — `capturePayment()` creates the mock provider response. Note that this provider call happens inside the still-open database transaction; with a real provider, a rollback after this point would leave a charge with no record.
11. `src/repositories/bookingRepository.ts` — `upsertPayment()` writes the payment record.
12. `src/repositories/bookingRepository.ts` — `updateBooking()` marks the booking `PAID`.
13. `src/repositories/auditRepository.ts` — `log()` records `payment.captured`.
14. Returns `{ data: BookingWithRelations }`

## Flow: Reject a guest from the host inbox
1. `src/tests/auth-permission-enforcement.test.ts` — calls `GET()` from the host inbox route with a mocked guest session.
2. `src/app/api/dashboard/host-bookings/route.ts` — `GET()` resolves the actor and calls `bookingService.getHostInbox()`.
3. `src/services/bookingService.ts` — `getHostInbox()` calls `requireRole(actor, ["HOST", "ADMIN"])`.
4. `src/lib/guards/authorization.ts` — `requireRole()` throws `AuthorizationError`.
5. `src/lib/http/api.ts` — `runRoute()` converts that error into a `403` JSON response.
6. Returns `{ error, code: "FORBIDDEN" }`

## Flow: Create a post-stay review
1. `src/app/api/reviews/route.ts` — `POST()` resolves the actor and validates the review payload.
2. `src/lib/validation/reviewSchemas.ts` — `createReviewSchema.parse()` enforces `rating` and comment length.
3. `src/services/reviewService.ts` — `createReview()` loads the booking, checks guest ownership, verifies the stay is no longer upcoming, and prevents duplicate reviews.
4. `src/lib/guards/authorization.ts` — `requireGuestBookingActor()` ensures the booking guest owns the review action.
5. `src/repositories/bookingRepository.ts` — `findById()` loads booking, listing, and host data.
6. `src/repositories/reviewRepository.ts` — `findByBookingId()` checks whether a review already exists.
7. `src/repositories/reviewRepository.ts` — `create()` inserts the review inside a transaction.
8. `src/repositories/auditRepository.ts` — `log()` records `review.created`.
9. Returns `{ data: Review }`

## Failure flows

### Failure: two hosts' approvals race for overlapping requests on one listing
1. Approve A and approve B both enter `approveBooking()`; each takes its Serializable snapshot at `findById` (`src/services/bookingService.ts:143`).
2. A wins `acquireListingLock()` (`:151`); B waits on the same `pg_advisory_xact_lock`.
3. A passes the overlap query (`:161-170`), updates to `APPROVED` (`:172-175`) and commits, releasing the lock.
4. B proceeds. Its re-read (`:153`) and overlap query (`:161`) run on the snapshot from step 1, which does not contain A's approval.
5. PostgreSQL's serializable checks see that B read rows A changed while A read the range B is changing, and abort B with SQLSTATE 40001.
6. Prisma throws `P2034`; `runRoute()` logs it and returns `500 INTERNAL_SERVER_ERROR` (`src/lib/http/api.ts:45-53`).
7. No double booking, but the host sees a generic error. If B had started after A committed, it would have got the intended `409 Another reservation already secured these dates` (`:169`).

This is traced, not reproduced: it needs two concurrent PostgreSQL sessions.

### Failure: guest cancels a paid FLEXIBLE stay after checking out
1. `POST /api/bookings/[bookingId]/cancel` (route cannot currently load; see README F1).
2. `assertCancelableActor` passes for the guest (`bookingService.ts:275`).
3. `nextStatus` is `CANCELLED` (`:286-287`), and `PAID -> CANCELLED` is allowed (`src/services/bookingStateMachine.ts:19`). No code compares dates.
4. `calculateRefundQuote` gets a negative `daysBeforeCheckIn` and FLEXIBLE returns `0.5` (`src/services/cancellationService.ts:44`).
5. Half of `subtotal + seasonal + cleaning` is refunded; `Payment` becomes `REFUNDED` with the original amount (`bookingService.ts:311-317`).

### Failure: cancelling the seeded paid booking refunds nothing
1. The seed creates `booking-paid-demo` as `PAID` but writes no `Payment` row (`prisma/seed.ts:66-85`).
2. `cancelBooking()` only computes a refund when `lockedBooking.status === "PAID" && lockedBooking.payment` (`bookingService.ts:294`).
3. `refundQuote` stays `null`; the booking becomes `CANCELLED`; the response is `{ booking, refundQuote: null }` (`:339-342`).

### Failure: a booking request for today is rejected
1. The booking panel sends `checkIn: "2026-10-06"` from an `<input type="date">` (`src/components/bookings/booking-panel.tsx:35-40`, `:61-66`).
2. `z.coerce.date()` makes it `2026-10-06T00:00:00.000Z` (`src/lib/validation/common.ts:13`).
3. On a server west of UTC, `startOfDay` of that instant is the local previous day, which is before `startOfDay(new Date())` (`bookingService.ts:57`).
4. `ValidationError("checkIn must be today or later")` becomes 400. Reproduced with the copied check under `TZ=America/Los_Angeles`; under `TZ=UTC` the same input passes.

## Debugging scenarios: symptom to line

| Symptom | First place to look | Why |
| --- | --- | --- |
| Every booking button and the search box fail; dashboards still load | `src/lib/validation/common.ts:16-24` with `bookingSchemas.ts:15` and `listingSchemas.ts:29-30` | refined schema extended at import time (F1) |
| `npm test`: one file fails before any test runs | `src/tests/validation-boundary.test.ts:3` | same import (F1) |
| Host clicks Approve and gets "Unexpected server error" under load | server log for `P2034`; `src/lib/http/api.ts:45` | serialization failure not mapped to 409 (F3) |
| Two users see different prices for the same dates on different deployments | `src/lib/pricing/pricingEngine.ts:33-36` and the server `TZ` | local-time night boundaries (F8) |
| Search shows a listing that booking then rejects with "Host availability blocks..." | `src/services/listingService.ts:62-64` vs `bookingService.ts:89-95` | both use the same `overlaps()`; check that the search request actually sent both dates, since without both the availability filter is skipped (`listingService.ts:52-54`) |
| Search shows a listing that booking rejects with "These dates are no longer available" | `listingService.ts:56-60` | search reads outside any transaction; another booking was approved in between |
| A guest got 50 % back but `Payment.amountCents` shows the full amount | `bookingService.ts:311-317` | refund amount stored only in the audit log (F5) |
| Guest got nothing back after the host cancelled | `bookingService.ts:294-303` | the guest's policy applies to host cancellations (F7) |
| "This booking already has a review" sometimes arrives as a 500 | `src/services/reviewService.ts:42-48` | check-then-insert race caught by the unique index (F11) |
| A review is refused with "Only completed stays can be reviewed" for a past stay | `reviewService.ts:34` | the booking was cancelled, rejected, or never paid; `COMPLETED` is never set, so `PAID` is what a finished stay looks like |
| Every request is 401 | `src/lib/auth/session.ts:22-29` | `DEMO_DEFAULT_USER_ID` not set and no header or cookie |
| Host inbox empty for the admin | `src/repositories/bookingRepository.ts:122-134` | query scoped to the admin's own listings |
