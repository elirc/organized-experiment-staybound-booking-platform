# Request Lifecycle

Request: Search listings for Santa Cruz with guest count and optional dates
1. `src/app/api/listings/route.ts` — `GET` reads `URLSearchParams`, converts them with `searchListingsSchema.parse()`, and calls `listingService.searchListings()`.
2. `src/lib/validation/listingSchemas.ts` — `searchListingsSchema` coerces dates and numbers, and rejects inverted price ranges before search logic runs.
3. `src/services/listingService.ts` — `searchListings()` loads candidate listings, filters out blocked or reserved date ranges, and computes pricing previews with `calculateBookingPrice()`.
4. `src/repositories/listingRepository.ts` — `findSearchCandidates()` fetches published listings with host, bookings, pricing rules, blocks, and reviews in one query.
5. `src/lib/pricing/pricingEngine.ts` — `calculateBookingPrice()` applies per-night seasonal adjustments when dates are present.
6. Intended to return `200` with `{ data: SearchListingResult[] }`. Today `listingSchemas.ts` throws when it is imported (`dateRangeSchema.partial` is not a function in Zod 3; finding F1 in `docs/architecture/README.md`), so this route fails before step 1 runs.

Request: Guest creates a booking request for a published listing
1. `src/app/api/bookings/route.ts` — `POST` resolves the actor with `getSessionUser()`, validates the body with `createBookingSchema.parse()`, and calls `bookingService.createBookingRequest()`.
2. `src/lib/auth/session.ts` — `getSessionUser()` loads the actor from header/cookie/env-backed demo session state.
3. `src/lib/validation/bookingSchemas.ts` — `createBookingSchema` enforces `listingId`, `guestCount`, and the `checkIn < checkOut` date rule.
4. `src/services/bookingService.ts` — `createBookingRequest()` first checks the role (`GUEST` or `ADMIN`) and that `checkIn` is not before today, outside any transaction; it then opens a serializable transaction, locks the listing, checks capacity, checks overlap, checks host availability blocks, computes pricing, and writes the booking.
5. `src/repositories/bookingRepository.ts` — `acquireListingLock()` serializes concurrent writes and `findOverlappingBlockingBooking()` rejects already-reserved dates.
6. `src/repositories/listingRepository.ts` — `findPublishedById()` loads the listing and related pricing/block data inside the same transaction.
7. `src/repositories/auditRepository.ts` — `log()` records `booking.requested` in the same transaction as the insert.
8. Intended to return `200` with `{ data: BookingWithRelations }`. Today `bookingSchemas.ts` throws on import (F1), so this route, and the approve, pay and cancel routes that import the same file, fail before the handler runs.

Request: Host approves a pending booking request
1. `src/app/api/bookings/[bookingId]/approve/route.ts` — `POST` resolves the actor, validates `{ approved: true }`, and calls `bookingService.approveBooking()`.
2. `src/lib/auth/session.ts` — `getSessionUser()` identifies the actor.
3. `src/lib/validation/bookingSchemas.ts` — `approveBookingSchema.parse()` rejects malformed approval payloads.
4. `src/services/bookingService.ts` — `approveBooking()` loads the booking, checks listing ownership, locks the listing, re-reads the booking, validates the `REQUESTED -> APPROVED` state transition, and re-runs the overlap query.
5. `src/lib/guards/authorization.ts` — `requireOwnershipOrAdmin()` rejects hosts who do not own the listing.
6. `src/services/bookingStateMachine.ts` — `assertBookingTransition()` enforces the valid transition.
7. `src/repositories/bookingRepository.ts` — `updateBooking()` persists the status change after `findOverlappingBlockingBooking()` confirms inventory is still free.
8. Intended to return `200` with `{ data: BookingWithRelations }`; blocked today by the same import failure (F1).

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
5. Intended to return `400` with `{ error: "Invalid request payload", code: "VALIDATION_ERROR", issues }`. This is the very schema that cannot be built today (F1); once it is fixed, this trace holds.

## Line-numbered trace: approving a booking

Every line number below is in `src/services/bookingService.ts` unless another file is named. `[tx]` marks work inside the Serializable transaction opened at `:141` (isolation level set at `:191`).

1. `src/app/api/bookings/[bookingId]/approve/route.ts:21` resolves the actor (no transaction yet). A missing or unknown user ends here with 401.
2. `route.ts:22` parses `{ approved: true }`. Anything else is a `ZodError`, so 400. (Once F1 in the architecture README is fixed; today the route module fails to load.)
3. `:141` `prisma.$transaction(..., { isolationLevel: Serializable })` begins.
4. `[tx]` `:143` `findById`. **This is the first statement, so the transaction's snapshot is taken here, before the lock.**
5. `[tx]` `:145-147` not found, so 404. Note that this comes before the ownership check, so any user can tell whether a booking id exists.
6. `[tx]` `:149` `requireOwnershipOrAdmin`, else 403.
7. `[tx]` `:151` `pg_advisory_xact_lock(hashtext(listingId))` (`bookingRepository.ts:45`). Blocks while another transaction holds the same listing's lock. `hashtext` returns a 32-bit integer, so two different listings can occasionally share a lock; that costs throughput, not correctness.
8. `[tx]` `:153` re-read. Under Serializable this sees the **same snapshot** as step 4, so it does not observe work committed while we waited.
9. `[tx]` `:159` `assertBookingTransition(status, "APPROVED")`, else 409.
10. `[tx]` `:161-170` overlap query against `APPROVED`/`PAID` rows, excluding this booking, else 409.
11. `[tx]` `:172-175` update to `APPROVED`, set `approvedAt`.
12. `[tx]` `:177-186` audit row `booking.approved`.
13. Commit. If PostgreSQL detects a serialization conflict here or earlier, Prisma throws `P2034`, which `runRoute()` turns into 500 (`src/lib/http/api.ts:45-53`).
14. `runRoute()` returns `NextResponse.json({ data })` with the default status 200 (`api.ts:20-21`).

The create, pay and cancel paths have the same shape. The differences:

| Path | Snapshot taken at | Lock at | Extra work inside the transaction |
| --- | --- | --- | --- |
| `createBookingRequest` | the lock statement, `:63` | `:63` | role and "today" checks run **before** the transaction (`:55-59`); blocks checked at `:89-95`; price computed at `:97-104` |
| `approveBooking` | `findById`, `:143` | `:151` | none |
| `payBooking` | `findById`, `:199` | `:207` | **calls the payment provider at `:228-232`** |
| `cancelBooking` | `findById`, `:269` | `:277` | **calls the refund provider at `:306-309`** when the booking is `PAID` and has a `Payment` |

## What a failure leaves behind

Because every write sits in one transaction, a thrown error leaves no booking, payment or audit rows. The exceptions are side effects outside the database:

| Failure point | Database state | Outside the database |
| --- | --- | --- |
| Any `AppError` before the provider call (404, 403, 409) | unchanged | nothing |
| Upsert or audit insert fails after `capturePayment()` (`:234-256`) | rolled back, booking still `APPROVED` | a real provider would have captured the money (today it is a mock, `paymentService.ts:12-22`) |
| Serialization failure on commit after a refund | rolled back, booking still `PAID` | a real provider would have refunded |
| Duplicate review race (`reviewService.ts:42-56`) | first review stored, second insert rejected by `Review.bookingId @unique` | client gets 500 |

## Real HTTP status codes

From `src/lib/http/api.ts:18-55` and `src/lib/http/errors.ts`:

| Status | `code` | Raised by |
| --- | --- | --- |
| 200 | none (body is `{ data }`) | every success, including creates; no route returns 201 |
| 400 | `VALIDATION_ERROR` | `ZodError` (`api.ts:23-32`, body has `issues`) or `ValidationError` (`errors.ts:35-39`), for example `checkIn must be today or later` (`bookingService.ts:58`) and `guestCount exceeds listing capacity` (`:76`) |
| 401 | `AUTH_REQUIRED` | no user id from header, cookie or env, or an unknown id (`session.ts:27-35`) |
| 403 | `FORBIDDEN` | the guards in `src/lib/guards/authorization.ts` and `assertCancelableActor` (`bookingService.ts:40-48`) |
| 404 | `NOT_FOUND` | missing booking or unpublished/missing listing |
| 409 | `CONFLICT` | illegal transition, overlapping booking, availability block, host booking own listing, duplicate review, review before checkout |
| 500 | `INTERNAL_SERVER_ERROR` | everything else: Prisma `P2034` serialization failures, `P2002` unique violations, and a malformed JSON body (`await request.json()` throws a `SyntaxError` before Zod runs, for example `src/app/api/bookings/route.ts:19`) |

If a route module itself fails to import (finding F1), the error happens before `runRoute()` exists, so the client gets Next.js's own error response rather than this envelope.
