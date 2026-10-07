# Auth And Permissions

Auth is demo-friendly but still explicit. Session resolution happens in `src/lib/auth/session.ts` inside `getSessionUser()`, which reads `x-demo-user-id`, then `demo_user_id`, then `DEMO_DEFAULT_USER_ID`, and finally loads the actual user record through `src/repositories/userRepository.ts` — `findSessionUserById()`. The design intent is that authorization runs on the loaded `User`, not on the raw header or cookie string. Be clear about what that does and does not buy: the lookup proves the id exists, but the caller chooses the id, so anyone who sends `x-demo-user-id: admin-demo` is the seeded admin. This is a demo identity mechanism, not authentication (see "Verified corrections" below).

Role-based access control is centralized in `src/lib/guards/authorization.ts`. `requireRole()` gates coarse role access, `requireOwnershipOrAdmin()` protects host-owned resources, and `requireGuestBookingActor()` protects guest-owned booking actions. Those guards are used from services rather than from components, for example:

- `src/services/listingService.ts` — `createListing()` calls `requireRole(actor, ["HOST", "ADMIN"])`.
- `src/services/bookingService.ts` — `approveBooking()` calls `requireOwnershipOrAdmin(actor, booking.listing.hostId)`.
- `src/services/bookingService.ts` — `payBooking()` and `src/services/reviewService.ts` — `createReview()` call `requireGuestBookingActor(actor, booking.guestId)`.

The route layer does not hide the auth flow. Each protected route resolves the actor explicitly before calling the service:

- Session is verified in `src/app/api/bookings/route.ts` via `getSessionUser()` before the request reaches `src/services/bookingService.ts` — `createBookingRequest()`.
- Session is verified in `src/app/api/bookings/[bookingId]/approve/route.ts` via `getSessionUser()` before the request reaches `src/services/bookingService.ts` — `approveBooking()`.
- Session is verified in `src/app/api/dashboard/host-bookings/route.ts` via `getSessionUser()` and the role check fires in `src/services/bookingService.ts` — `getHostInbox()` before any host-scoped repository read.

Ownership scoping is also centralized. The service methods choose the owner id; the client never gets to supply it:

- Guest trip reads are scoped in `src/services/bookingService.ts` — `getGuestTrips(actor)` which calls `src/repositories/bookingRepository.ts` — `findBookingsForGuest(actor.id)`.
- Host inbox reads are scoped in `src/services/bookingService.ts` — `getHostInbox(actor)` which calls `src/repositories/bookingRepository.ts` — `findBookingsForHost(actor.id)`.
- Listing ownership for approval is enforced in `src/services/bookingService.ts` — `approveBooking()` by comparing `actor.id` with `booking.listing.hostId`.

Inventory protection is part of authorization-adjacent security. `src/services/bookingService.ts` does not trust that earlier availability checks were enough. `approveBooking()`, `payBooking()` and `cancelBooking()` acquire a listing-scoped advisory lock through `src/repositories/bookingRepository.ts` — `acquireListingLock()` and then re-read the booking; approve and pay then re-run `findOverlappingBlockingBooking()`. Because the transactions are Serializable, the re-read returns the snapshot taken at the transaction's first statement, not data committed while waiting for the lock; the overlap protection actually comes from PostgreSQL's serialization check (finding F3 in `docs/architecture/README.md`).

## Role matrix

- `GUEST`
  Can search listings through `src/app/api/listings/route.ts` — `GET`.
  Can create booking requests through `src/app/api/bookings/route.ts` — `POST`.
  Can pay their own approved booking through `src/services/bookingService.ts` — `payBooking()`.
  Can cancel their own requested, approved, or paid booking through `src/services/bookingService.ts` — `cancelBooking()`.
  Cannot read the host inbox because `src/services/bookingService.ts` — `getHostInbox()` calls `requireRole(actor, ["HOST", "ADMIN"])`.
- `HOST`
  Can create listings through `src/services/listingService.ts` — `createListing()`.
  Can read their own host inbox through `src/services/bookingService.ts` — `getHostInbox()`.
  Can approve pending requests they own through `src/services/bookingService.ts` — `approveBooking()`.
  Can reject or cancel bookings on their own listings through `src/services/bookingService.ts` — `cancelBooking()`.
  Cannot pay as a guest because `src/services/bookingService.ts` — `payBooking()` calls `requireGuestBookingActor()`.
- `ADMIN`
  Bypasses ownership checks in `src/lib/guards/authorization.ts` — `requireOwnershipOrAdmin()` and `requireGuestBookingActor()` but still goes through the same service methods and transaction boundaries as regular actors.

## Multi-tenancy note

Multi-tenancy is not implemented. To add it later without a rewrite:

- Add `tenantId` to tenant-owned models in `prisma/schema.prisma`, especially `User`, `Listing`, `Booking`, `Review`, and `AuditLog`.
- Extend `src/lib/auth/session.ts` — `getSessionUser()` to resolve both actor identity and tenant context.
- Update repository filters in `src/repositories/listingRepository.ts`, `src/repositories/bookingRepository.ts`, and `src/repositories/reviewRepository.ts` so every tenant-owned query includes `tenantId`.
- Keep tenant scoping in repositories and ownership/role rules in services; do not push tenant checks into UI files.

## Verified corrections

- **Identity is caller-supplied.** `getSessionUser()` (`src/lib/auth/session.ts:22-25`) reads `x-demo-user-id` before anything else. There is no middleware (`src/middleware.ts` does not exist), no password, no signature, and the seeded ids are fixed strings (`prisma/seed.ts:15-17`). Loading the `User` row (`:31-35`) proves the id exists, not that the caller owns it. Every guard below is therefore only as strong as the header. The earlier wording of this page has been corrected.
- **With `DEMO_DEFAULT_USER_ID` set, there are no anonymous requests.** Any request without a header or cookie becomes that user. 401 only happens when the variable is unset or names a missing user.
- **`cancelBooking()` also locks and re-reads**, not only approve and pay (`src/services/bookingService.ts:277-279`). And the re-read does not see fresh data under Serializable isolation (README finding F3).
- **Not-found comes before forbidden.** `approveBooking()`, `payBooking()` and `cancelBooking()` all return 404 for an unknown id before checking ownership (`bookingService.ts:145-149`, `:201-205`, `:271-275`), so a 403 tells the caller that the booking exists.
- **`GET /api/listings` and `GET /api/listings/[listingId]/availability` need no session.** The search include returns `host.email` (`src/repositories/listingRepository.ts:17-24`), and the availability calendar returns the ids of approved and paid bookings (`src/services/listingService.ts:130-138`).

## Role matrix, computed

The guards from `src/lib/guards/authorization.ts:16-40` and `assertCancelableActor` (`bookingService.ts:40-48`) were copied verbatim and run against a booking owned by `guest-demo` on a listing hosted by `host-demo`. "allow" means the guard passed; the state machine may still refuse.

| Actor | Create request (`:55`) | Approve (`:149`) | Pay and review (`:205`, `reviewService.ts:32`) | Cancel (`:275`) | Host inbox, create listing | Guest trips (`:356`) |
| --- | --- | --- | --- | --- | --- | --- |
| guest who owns the booking | allow | 403 | allow | allow | 403 | allow |
| another guest | allow | 403 | 403 | 403 | 403 | allow (own trips) |
| host who owns the listing | 403 | allow | 403 | allow | allow | 403 |
| another host | 403 | 403 | 403 | 403 | allow (own data) | 403 |
| admin | allow | allow | allow | allow | allow | allow |

What cancelling produces, by booking status (same run):

| Status | Guest cancels | Host or admin cancels |
| --- | --- | --- |
| `REQUESTED` | `CANCELLED` | `REJECTED` |
| `APPROVED` | `CANCELLED` | `CANCELLED` |
| `PAID` | `CANCELLED` with refund by policy | `CANCELLED` with refund by **the same guest policy** (finding F7) |
| `REJECTED`, `CANCELLED`, `COMPLETED` | 409 | 409 |

Two consequences worth knowing:

- An admin cancelling a `REQUESTED` booking on the guest's behalf records it as `REJECTED` (`isHostDecision` is true for any admin, `bookingService.ts:285`).
- An admin who calls `GET /api/dashboard/host-bookings` sees only bookings on listings where `hostId` is the admin's own id (`bookingRepository.ts:122-134`). The role check lets admins in, but the query is still scoped to `actor.id`, so the admin inbox is normally empty.

## Exercises

1. **Goal:** see the spoofing. **Check:** with the dev server running, `curl -H "x-demo-user-id: admin-demo" localhost:3000/api/session` returns Avery Admin whatever `DEMO_DEFAULT_USER_ID` is set to (`session.ts:23`).
2. **Goal:** find where ownership is decided by data the client cannot choose. **Check:** `getGuestTrips` and `getHostInbox` pass `actor.id` (`bookingService.ts:352,357`); approve, pay and cancel compare against `booking.listing.hostId` or `booking.guestId` loaded from the database. No route takes an owner id from the body.
3. **Goal:** design the smallest real-auth change. **Check:** a good answer replaces only `getSessionUser()` (a signed session cookie or a JWT verified there) and removes the header branch; no service or guard needs to change, because they all receive a `SessionUser`.
4. **Goal:** decide whether a host should be able to approve as an admin would. **Check:** `requireOwnershipOrAdmin` (`authorization.ts:22-30`) lets every admin approve any booking, and nothing logs that the approver was not the host beyond the `actorId` on the audit row (`bookingService.ts:178`).
