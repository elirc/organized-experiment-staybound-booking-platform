# Testing Rationale

## `host booking inbox authorization` in `src/tests/auth-permission-enforcement.test.ts`
This is worth a test because the host inbox exposes operational booking data and guest identity data. The route `src/app/api/dashboard/host-bookings/route.ts` should reject a guest actor before `src/repositories/bookingRepository.ts` — `findBookingsForHost()` ever runs. A more thorough production suite would add integration coverage for real session resolution and verify the exact JSON error envelope returned by `src/lib/http/api.ts` — `runRoute()`.

## `rejects a booking payload whose checkout is before checkin` in `src/tests/validation-boundary.test.ts`
This behavior matters because invalid date ranges create negative-night stays, broken pricing, and broken availability checks. The test guards the Zod boundary in `src/lib/validation/bookingSchemas.ts` and `src/lib/validation/common.ts`. A more thorough production suite would add fuzzing around timezone boundaries, same-day bookings, and max stay rules if the product later introduces them.

## `rejects skipping directly from REQUESTED to PAID` in `src/tests/booking-state-transition.test.ts`
This is worth testing because the host approval step is part of the product contract, not optional workflow glue. The test locks down `src/services/bookingStateMachine.ts` — `assertBookingTransition()` so future refactors cannot silently bypass approval. A more thorough production suite would add transition tests for every allowed and disallowed edge, including cancellation after payment and repeated terminal transitions.

## `scopes the guest trip query to the authenticated guest id` in `src/tests/data-isolation.test.ts`
This behavior matters because travel history is sensitive personal data. The test proves `src/services/bookingService.ts` — `getGuestTrips()` chooses the owner id from the actor rather than from client-controlled input before calling `src/repositories/bookingRepository.ts` — `findBookingsForGuest()`. A more thorough production suite would add database-backed tests with two guests and verify that no cross-user rows are returned at the SQL layer.
