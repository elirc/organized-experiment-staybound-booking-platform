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
4. `src/services/bookingService.ts` — `payBooking()` checks guest ownership and starts a serializable transaction.
5. `src/lib/guards/authorization.ts` — `requireGuestBookingActor()` enforces that only the booking guest or admin can pay.
6. `src/repositories/bookingRepository.ts` — `acquireListingLock()` serializes payment against competing inventory mutations.
7. `src/repositories/bookingRepository.ts` — `findById()` re-reads the booking under the lock.
8. `src/services/bookingStateMachine.ts` — `assertBookingTransition()` enforces `APPROVED -> PAID`.
9. `src/repositories/bookingRepository.ts` — `findOverlappingBlockingBooking()` guards against stale approved requests.
10. `src/services/paymentService.ts` — `capturePayment()` creates the mock provider response.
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
