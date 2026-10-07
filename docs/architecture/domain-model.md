# Domain Model

```mermaid
erDiagram
    User ||--o{ Listing : hosts
    User ||--o{ Booking : makes
    User ||--o{ Review : writes
    User ||--o{ Review : receives
    User ||--o{ AuditLog : acts_in
    Listing ||--o{ SeasonalPricingRule : has
    Listing ||--o{ AvailabilityBlock : blocks
    Listing ||--o{ Booking : receives
    Listing ||--o{ Review : aggregates
    Booking ||--o| Payment : captures
    Booking ||--o| Review : unlocks
```

## Entity ownership

- `User`
  Schema/model file: `prisma/schema.prisma` — `model User`
  Primary service owner: `src/lib/auth/session.ts` — `getSessionUser()` resolves the actor used by every privileged workflow.
- `Listing`
  Schema/model file: `prisma/schema.prisma` — `model Listing`
  Primary service owner: `src/services/listingService.ts` — `searchListings()`, `getPublicListing()`, and `getAvailabilityCalendar()`.
- `SeasonalPricingRule`
  Schema/model file: `prisma/schema.prisma` — `model SeasonalPricingRule`
  Primary service owner: `src/lib/pricing/pricingEngine.ts` — `calculateBookingPrice()` applies rule windows per night.
- `AvailabilityBlock`
  Schema/model file: `prisma/schema.prisma` — `model AvailabilityBlock`
  Primary service owner: `src/services/listingService.ts` — `getAvailabilityCalendar()` and `src/services/bookingService.ts` — `createBookingRequest()` treat these ranges as unavailable inventory.
- `Booking`
  Schema/model file: `prisma/schema.prisma` — `model Booking`
  Primary service owner: `src/services/bookingService.ts` — `createBookingRequest()`, `approveBooking()`, `payBooking()`, and `cancelBooking()`.
- `Payment`
  Schema/model file: `prisma/schema.prisma` — `model Payment`
  Primary service owner: `src/services/paymentService.ts` — `capturePayment()` and `refundPayment()`, coordinated by `src/services/bookingService.ts`.
- `Review`
  Schema/model file: `prisma/schema.prisma` — `model Review`
  Primary service owner: `src/services/reviewService.ts` — `createReview()`.
- `AuditLog`
  Schema/model file: `prisma/schema.prisma` — `model AuditLog`
  Primary service owner: `src/repositories/auditRepository.ts` — `log()`, called from `src/services/bookingService.ts` and `src/services/reviewService.ts`.

## Relationship notes

- Listing availability is derived from two sources:
  `src/services/listingService.ts` checks both approved/paid bookings and `AvailabilityBlock` ranges, while `src/services/bookingService.ts` re-checks the same rule inside a transaction before writes.
- Pricing is intentionally historical:
  `Booking` stores `subtotalCents`, `seasonalAdjustmentCents`, `cleaningFeeCents`, `serviceFeeCents`, and `totalCents` in `prisma/schema.prisma` so old reservations do not change when future pricing rules are edited.
- Reviews are tied to bookings instead of listing ids alone:
  `src/services/reviewService.ts` loads the booking first and refuses review creation unless the stay is already completed or paid and the checkout date has passed.

## Constraints the database actually enforces

Read from `prisma/schema.prisma` and `prisma/migrations/0001_init/migration.sql`. Anything not in this table is enforced only by application code, or not at all.

| Constraint | Where | Consequence |
| --- | --- | --- |
| `User.email` unique | `schema.prisma:71` | Two users cannot share an email. |
| `Payment.bookingId` unique | `schema.prisma:167` | At most one payment row per booking, so a refund overwrites the capture row (`bookingRepository.upsertPayment()`, `src/repositories/bookingRepository.ts:107-120`) instead of adding a second row. This is why partial refunds are lost (README finding F5). |
| `Review.bookingId` unique | `schema.prisma:180` | The real duplicate-review guard. The service's own check (`reviewService.ts:42-46`) is outside a transaction, so under a race this constraint fires and the client gets a 500 (F11). |
| Foreign keys, with `onDelete: Cascade` from Listing to rules, blocks, bookings and reviews, and from Booking to payment and review | `schema.prisma:117,130,154,175,187-188` | Deleting a listing silently deletes its booking and payment history. No code deletes listings today. |
| `NOT NULL` on all money columns | `migration.sql:25-27,65-69,82` | Amounts cannot be missing. |

What is **not** enforced by the database:

- No exclusion constraint on `Booking (listingId, tstzrange(checkIn, checkOut))`. Overlap protection is the advisory lock plus `findOverlappingBlockingBooking()` (`bookingRepository.ts:43-76`). Any writer that bypasses `bookingService` (the seed, a SQL console, a future admin script) can store overlapping `APPROVED` bookings.
- No `CHECK (checkOut > checkIn)`. Only the Zod refine (`src/lib/validation/common.ts:21-24`) guards ordering.
- No `CHECK` that cents are non-negative or that `rating` is 1 to 5. Zod covers these at the API (`listingSchemas.ts:20-22`, `reviewSchemas.ts:15`); the seed and direct SQL are unchecked.
- No constraint tying `Review.listingId` and `Review.recipientId` to the booking's listing and host. `reviewService.ts:49-56` copies them from the booking, so they are correct only because of that code.
- `checkIn`/`checkOut` are `TIMESTAMP(3)` without time zone (`migration.sql:61-62`), and the code stores whatever instant the client sent. A "date" here is really an instant, which is the root of README finding F8.

## Enum values nothing writes

Counted with `grep -rn` over `src` and `prisma/seed.ts`:

| Enum value | Defined | Written anywhere? |
| --- | --- | --- |
| `ListingStatus.ARCHIVED` | `schema.prisma:27` | No |
| `BookingStatus.COMPLETED` | `schema.prisma:42` | No. It is a legal target in `bookingStateMachine.ts:19` and is read by `reviewService.ts:34`, but no code moves a booking to it. |
| `PaymentStatus.INITIATED`, `VOIDED` | `schema.prisma:56,59` | No. Payments are born `CAPTURED` (`paymentService.ts:16`) and can only become `REFUNDED` (`:28`). |
| `AvailabilityBlockReason.HOST_BLOCK`, `MAINTENANCE` | `schema.prisma:51-52` | No. No API or seed creates availability blocks at all. |
| `AuditEntityType.LISTING` | `schema.prisma:64` | No. Listing creation is not audited. |

## Write-only fields

These are written but never read by any service, route or component:

- `Booking.approvedAt` (`bookingService.ts:174`), `Booking.paidAt` (`:243`), `Booking.cancellationReason` (`:323`). `Booking.cancelledAt` is written at `:324`; the value read at `:302` is the local variable, not the column.
- `Payment.refundedAt` (`bookingService.ts:316`) and `Payment.processorPayload` (`:238`, `:315`).

They are reasonable to keep for support and analytics, but nothing in the app depends on them, so a bug that stopped writing them would go unnoticed.

## Booking money fields, worked through

Using the seeded listing (18,000 cents a night, 4,500 cleaning, 2,200 service) and the copied pricing code run under `TZ=UTC`:

| Stay | Nights | `subtotalCents` | `seasonalAdjustmentCents` | `totalCents` |
| --- | --- | --- | --- | --- |
| 2026-05-10 to 05-14 (the seeded booking) | 4 | 72,000 | 0 | 78,700 |
| 2026-06-01 to 06-04 (summer +18 %) | 3 | 54,000 | 9,720 | 70,420 |
| 2026-12-30 to 2027-01-02 (holiday +3,500 per night) | 3 | 54,000 | 10,500 | 71,200 |

`totalCents = subtotal + seasonal + cleaning + service` (`pricingEngine.ts:64-68`). The seeded booking's stored totals (`prisma/seed.ts:77-81`) match the computed ones. Refunds start from `subtotal + seasonal + cleaning` and never return the service fee (`cancellationService.ts:26-27`).

## Exercise

**Goal:** prove to yourself that overlap safety lives only in code.

1. Find every place that writes `Booking.status`. (`grep -n "status:" src/services/bookingService.ts`, plus `prisma/seed.ts:76`. The grep also hits the two `Payment` status lines, `:237` and `:314`; ignore those.)
2. For each, say whether it holds the listing advisory lock.
3. Write the SQL for an exclusion constraint that would make the database reject two overlapping `APPROVED`/`PAID` bookings for one listing.

**Check:** your list should contain `createRequest` (`:106-118`, status `REQUESTED`) and the three `updateBooking` calls (`:172-175`, `:241-244`, `:321-325`), all under the lock, and the seed, which is not. Your constraint needs the `btree_gist` extension and a `WHERE (status IN ('APPROVED','PAID'))` clause, and a range built with `'[)'` bounds to keep back-to-back stays legal.
