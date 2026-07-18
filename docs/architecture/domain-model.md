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
    Booking ||--|| Payment : captures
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
