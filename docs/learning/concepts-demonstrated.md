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
Also see: `src/services/bookingService.ts` — `approveBooking()` and `payBooking()` which re-read the booking after acquiring the lock.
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
