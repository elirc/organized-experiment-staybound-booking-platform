# Request Lifecycle

Request: Search listings for Santa Cruz with guest count and optional dates
1. `src/app/api/listings/route.ts` — `GET` reads `URLSearchParams`, converts them with `searchListingsSchema.parse()`, and calls `listingService.searchListings()`.
2. `src/lib/validation/listingSchemas.ts` — `searchListingsSchema` coerces dates and numbers, and rejects inverted price ranges before search logic runs.
3. `src/services/listingService.ts` — `searchListings()` loads candidate listings, filters out blocked or reserved date ranges, and computes pricing previews with `calculateBookingPrice()`.
4. `src/repositories/listingRepository.ts` — `findSearchCandidates()` fetches published listings with host, bookings, pricing rules, blocks, and reviews in one query.
5. `src/lib/pricing/pricingEngine.ts` — `calculateBookingPrice()` applies per-night seasonal adjustments when dates are present.
6. Returns `200` with `{ data: SearchListingResult[] }`

Request: Guest creates a booking request for a published listing
1. `src/app/api/bookings/route.ts` — `POST` resolves the actor with `getSessionUser()`, validates the body with `createBookingSchema.parse()`, and calls `bookingService.createBookingRequest()`.
2. `src/lib/auth/session.ts` — `getSessionUser()` loads the actor from header/cookie/env-backed demo session state.
3. `src/lib/validation/bookingSchemas.ts` — `createBookingSchema` enforces `listingId`, `guestCount`, and the `checkIn < checkOut` date rule.
4. `src/services/bookingService.ts` — `createBookingRequest()` opens a serializable transaction, locks the listing, checks capacity, checks overlap, checks host availability blocks, computes pricing, and writes the booking.
5. `src/repositories/bookingRepository.ts` — `acquireListingLock()` serializes concurrent writes and `findOverlappingBlockingBooking()` rejects already-reserved dates.
6. `src/repositories/listingRepository.ts` — `findPublishedById()` loads the listing and related pricing/block data inside the same transaction.
7. `src/repositories/auditRepository.ts` — `log()` records `booking.requested` in the same transaction as the insert.
8. Returns `200` with `{ data: BookingWithRelations }`

Request: Host approves a pending booking request
1. `src/app/api/bookings/[bookingId]/approve/route.ts` — `POST` resolves the actor, validates `{ approved: true }`, and calls `bookingService.approveBooking()`.
2. `src/lib/auth/session.ts` — `getSessionUser()` identifies the actor.
3. `src/lib/validation/bookingSchemas.ts` — `approveBookingSchema.parse()` rejects malformed approval payloads.
4. `src/services/bookingService.ts` — `approveBooking()` loads the booking, checks listing ownership, locks the listing, re-reads the booking, validates the `REQUESTED -> APPROVED` state transition, and re-runs the overlap query.
5. `src/lib/guards/authorization.ts` — `requireOwnershipOrAdmin()` rejects hosts who do not own the listing.
6. `src/services/bookingStateMachine.ts` — `assertBookingTransition()` enforces the valid transition.
7. `src/repositories/bookingRepository.ts` — `updateBooking()` persists the status change after `findOverlappingBlockingBooking()` confirms inventory is still free.
8. Returns `200` with `{ data: BookingWithRelations }`

Request: Guest actor tries to read the protected host inbox
1. `src/app/api/dashboard/host-bookings/route.ts` — `GET` resolves the actor and calls `bookingService.getHostInbox()`.
2. `src/lib/auth/session.ts` — `getSessionUser()` returns the authenticated actor.
3. `src/services/bookingService.ts` — `getHostInbox()` calls `requireRole(actor, ["HOST", "ADMIN"])`.
4. `src/lib/guards/authorization.ts` — `requireRole()` throws `AuthorizationError` for a `GUEST`.
5. `src/lib/http/api.ts` — `runRoute()` catches the error and maps it to the JSON error envelope.
6. Returns `403` with `{ error, code: "FORBIDDEN" }`

Request: Guest submits an invalid booking payload with checkout before checkin
1. `src/app/api/bookings/route.ts` — `POST` reads the body and passes it to `createBookingSchema.parse()`.
2. `src/lib/validation/bookingSchemas.ts` — `createBookingSchema` inherits the date ordering rule from `dateRangeSchema`.
3. `src/lib/validation/common.ts` — `dateRangeSchema.refine()` rejects `checkOut <= checkIn`.
4. `src/lib/http/api.ts` — `runRoute()` catches the `ZodError` and returns a validation envelope.
5. Returns `400` with `{ error: "Invalid request payload", code: "VALIDATION_ERROR", issues }`
