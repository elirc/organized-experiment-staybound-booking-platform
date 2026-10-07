# Testing Rationale

## `host booking inbox authorization` in `src/tests/auth-permission-enforcement.test.ts`
This is worth a test because the host inbox exposes operational booking data and guest identity data. The route `src/app/api/dashboard/host-bookings/route.ts` should reject a guest actor before `src/repositories/bookingRepository.ts` — `findBookingsForHost()` ever runs. A more thorough production suite would add integration coverage for real session resolution and verify the exact JSON error envelope returned by `src/lib/http/api.ts` — `runRoute()`.

## `rejects a booking payload whose checkout is before checkin` in `src/tests/validation-boundary.test.ts`
This behavior matters because invalid date ranges create negative-night stays, broken pricing, and broken availability checks. The test guards the Zod boundary in `src/lib/validation/bookingSchemas.ts` and `src/lib/validation/common.ts`. A more thorough production suite would add fuzzing around timezone boundaries, same-day bookings, and max stay rules if the product later introduces them. As written, this test cannot pass or fail on its assertion: importing `bookingSchemas.ts` throws `TypeError: dateRangeSchema.extend is not a function` under Zod 3, so the file errors at load (see the inventory below).

## `rejects skipping directly from REQUESTED to PAID` in `src/tests/booking-state-transition.test.ts`
This is worth testing because the host approval step is part of the product contract, not optional workflow glue. The test locks down `src/services/bookingStateMachine.ts` — `assertBookingTransition()` so future refactors cannot silently bypass approval. A more thorough production suite would add transition tests for every allowed and disallowed edge, including cancellation after payment and repeated terminal transitions.

## `scopes the guest trip query to the authenticated guest id` in `src/tests/data-isolation.test.ts`
This behavior matters because travel history is sensitive personal data. The test proves `src/services/bookingService.ts` — `getGuestTrips()` chooses the owner id from the actor rather than from client-controlled input before calling `src/repositories/bookingRepository.ts` — `findBookingsForGuest()`. A more thorough production suite would add database-backed tests with two guests and verify that no cross-user rows are returned at the SQL layer.

## Counted inventory

| File | `it` blocks | What it imports | Needs a database? | Runs today? |
| --- | --- | --- | --- | --- |
| `src/tests/auth-permission-enforcement.test.ts` | 1 | the host-bookings route, with session and repository mocked | no | yes, as far as can be traced: the route imports no schema file |
| `src/tests/booking-state-transition.test.ts` | 1 | `assertBookingTransition` | no | yes |
| `src/tests/data-isolation.test.ts` | 1 | `bookingService`, with `findBookingsForGuest` mocked | no (the real Prisma client is constructed but never queried) | yes, as far as can be traced |
| `src/tests/validation-boundary.test.ts` | 1 | `createBookingSchema` | no | **no**: the import throws (README finding F1) |

Total: 4 files, 4 tests, 0 integration tests. Nothing tests pricing, refunds, overlap, locking, payment, reviews, or any route other than the host inbox. The vitest config is `environment: "node"` with an `@` alias to `src` (`vitest.config.ts`). The suite was not run for this revision because dependencies are not installed and installing them was out of scope; the "runs today" column is traced.

## Checks run for these docs

Three scratch scripts were written outside the repo and run with `node --test` (Node's built-in runner, no dependencies installed). They are not committed. Everything copied was copied verbatim with TypeScript types removed.

| Script | What it copied | Result |
| --- | --- | --- |
| zod schemas | `common.ts:13-24`, the `extend`/`partial` calls from `bookingSchemas.ts:15` and `listingSchemas.ts:29-30`, against zod 3.25.76 | 5 of 5 pass. Printed `constructor: ZodEffects`, `TypeError: dateRangeSchema.extend is not a function`, `TypeError: dateRangeSchema.partial is not a function`, `5-hour range success: true`, `'2026-10-10' coerces to 2026-10-10T00:00:00.000Z`. |
| dates, pricing, refunds | `pricingEngine.ts:32-78`, `cancellationService.ts:24-56`, `overlaps()` and the today check from `bookingService.ts`, the transition table | 3 of 3 pass under both `TZ=UTC` and `TZ=America/Los_Angeles`. date-fns was not available on the machine, so `startOfDay`, `eachDayOfInterval`, `isWithinInterval` and `differenceInCalendarDays` are hand-written stand-ins that follow date-fns v4's documented behaviour. Treat the date results as strong evidence, not proof. |
| guards | `authorization.ts:16-40`, `assertCancelableActor`, the cancel `nextStatus` logic, the transition table | 2 of 2 pass. Produced the role and cancel matrices in `docs/architecture/auth-and-permissions.md`. |

Selected outputs (UTC unless stated):

```text
seed booking 05-10..05-14: nightlyCount 4, totalCents 78700
summer 06-01..06-04:       seasonalAdjustmentCents 9720 (UTC) vs 6480 (Los Angeles)
5-hour stay:               nightlyCount 2, totalCents 42700
DST 03-07..03-09 (local):  nightlyCount 2 (UTC) vs 1 (Los Angeles)
today rejected as past:    false (UTC) vs true (Los Angeles)
MODERATE, 5 days out:      refund 76500 (UTC) vs 38250 (Los Angeles, counted as 4 days)
FLEXIBLE days=-1:          pct 0.5, refund 38250
back-to-back stays overlap: false
allowed edges: 7 of 36 pairs
```

## Check ladder

Each step is something you can do with plain Node and a copy of the function, before touching a database.

1. **Goal:** confirm F1. Copy `src/lib/validation/common.ts` and the `createBookingSchema` line into an `.mjs` file that imports any Zod 3. **Check:** it throws `TypeError` before any test body runs.
2. **Goal:** make it pass. Build `const dateRangeObject = z.object({...})`, then `createBookingSchema = dateRangeObject.extend({...}).refine(...)`. **Check:** `safeParse` of the existing test payload returns `success: false` with a `checkOut` issue.
3. **Goal:** see the time-zone dependence. Run the copied `calculateBookingPrice` for `"2026-06-01"` to `"2026-06-04"` with `TZ=UTC` and again with `TZ=America/Los_Angeles`. **Check:** the seasonal adjustment differs (9,720 vs 6,480 with the seeded rule).
4. **Goal:** enumerate the state machine. Loop over all 36 pairs. **Check:** exactly 7 are allowed.
5. **Goal:** pin the refund table. Run every policy at 0, 1, 4, 5, 6 and 7 days. **Check:** the boundaries are FLEXIBLE at 1 day, MODERATE at 1 and 5, STRICT at 7, and the kept amount is never below the 2,200-cent service fee.

## Tests worth adding

In priority order, each tied to a finding in `docs/architecture/README.md`:

1. Import every route module once (F1). A single test that does `await import(...)` for each file under `src/app/api` would have caught the broken schemas.
2. A table test for `calculateRefundQuote` covering each policy boundary, negative days (F6) and the service fee.
3. `calculateBookingPrice` with fixed `TZ` values and a DST-crossing range, asserting the night count (F8, F9). Run it with `TZ` set in the test script so CI is deterministic.
4. A database-backed test that fires two `approveBooking()` calls for overlapping requests with `Promise.all` and asserts exactly one `APPROVED` row and that the other call fails with 409 rather than 500 (F3). Needs PostgreSQL.
5. A cancellation test asserting what `Payment` looks like after a 50 % refund (F5), to force a decision about storing the refunded amount.
6. A review test for concurrent duplicates expecting 409 (F11).
7. A guard test for `requireGuestBookingActor` rejecting a `HOST` whose id equals the booking's `guestId`, which is the one subtle branch in `authorization.ts:37`.
