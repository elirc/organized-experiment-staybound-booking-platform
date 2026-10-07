# Build Journal

## Stage 1 — Project summary and stack selection
- Built: The app skeleton, package manifest, TypeScript config, Tailwind config, and Next app shell in `package.json`, `tsconfig.json`, `tailwind.config.ts`, and `src/app/layout.tsx`.
- Decision: Keep the requested stack defaults and choose Prisma over Drizzle.
- Why: `src/services/bookingService.ts` depends on readable transactions, relational includes, and explicit isolation levels.

### Decision log — ORM choice
- Why this matters: The ORM shape influences how readable service/repository boundaries remain once transactions and relational workflows get complicated.
- Options:
  Prisma: easiest to read in `src/repositories/*.ts`, strong transaction ergonomics, but more generated abstraction.
  Drizzle: more SQL-like and explicit, but would require more hand-rolled patterns for the teaching surface in this specific app.
  Raw SQL only: maximal control, but too much incidental complexity for this learning project.
- Choice: Prisma.
- Why this won: The repository files such as `src/repositories/bookingRepository.ts` stay compact while still exposing transaction boundaries clearly.
- What junior/mid/senior engineers notice:
  Junior: “I can read the queries without getting lost in setup.”
  Mid: “Transactions and relation loading are explicit enough to trace.”
  Senior: “The abstraction is acceptable because concurrency-critical code still shows the lock and overlap query clearly.”

## Stage 2 — Domain model and persistence design
- Built: `prisma/schema.prisma`, `prisma/migrations/0001_init/migration.sql`, and `prisma/seed.ts`.
- Decision: Model `Booking`, `Payment`, `Review`, `AvailabilityBlock`, `SeasonalPricingRule`, and `AuditLog` as first-class tables instead of pushing everything into a single booking record.
- Why: The workflow is richer than CRUD, and later rules would become fragile if money, pricing, and audit events were implicit.

### Decision log — Multi-tenancy
- Why this matters: Adding tenant scoping later is expensive if identity, repositories, and model boundaries are not prepared for it.
- Options:
  Full multi-tenancy now: realistic for B2B software, but unnecessary complexity for a consumer marketplace demo.
  No multi-tenancy and no future seam: fastest today, but expensive later.
  No multi-tenancy now, but explicit actor/ownership boundaries: simplest realistic option for this product.
- Choice: No multi-tenancy for v1, but actor-owned boundaries in services and repositories.
- Why this won: `src/services/bookingService.ts` and `src/repositories/bookingRepository.ts` already centralize scoping, so tenant filters can be layered in later.
- What junior/mid/senior engineers notice:
  Junior: “Not every app needs tenants.”
  Mid: “Ownership rules should still be centralized.”
  Senior: “The migration path matters even when the feature is out of scope.”

## Stage 3 — Auth, RBAC, and API boundaries
- Built: `src/lib/auth/session.ts`, `src/lib/guards/authorization.ts`, `src/lib/http/api.ts`, route handlers under `src/app/api/**`, and Zod schemas under `src/lib/validation/**`.
- Decision: Keep auth explicit in every route and permission checks centralized in services and guards.
- Why: This makes the request lifecycle easy to inspect in code review and easy to document in `docs/architecture/request-lifecycle.md`.

### Decision log — REST vs tRPC
- Why this matters: The API boundary determines how easy it is to trace validation, auth, and service calls through the codebase.
- Options:
  REST route files: explicit and easy to follow in App Router.
  tRPC: strong end-to-end typing, but less obvious as a teaching artifact for request lifecycle tracing.
  GraphQL: flexible reads, but overkill for the workflow-heavy backend focus here.
- Choice: REST route files.
- Why this won: A request can be traced directly from `src/hooks/useHostInbox.ts` to `src/app/api/dashboard/host-bookings/route.ts` to `src/services/bookingService.ts`.
- What junior/mid/senior engineers notice:
  Junior: “Each endpoint has a clear home.”
  Mid: “Validation and auth are easy to find.”
  Senior: “The boundary is boring in a good way.”

## Stage 4 — Booking workflow, concurrency, and pricing rules
- Built: `src/services/bookingService.ts`, `src/services/bookingStateMachine.ts`, `src/services/paymentService.ts`, `src/services/cancellationService.ts`, `src/lib/pricing/pricingEngine.ts`, and `src/repositories/bookingRepository.ts`.
- Decision: Protect inventory with a transaction, a listing-scoped advisory lock, a re-read under the lock, and an overlap query at approval/payment time.
- Why: Availability is a data integrity problem, not only a search problem.

### Decision log — Double-booking prevention
- Why this matters: The hardest bug in this app is selling the same dates twice.
- Options:
  UI-only availability checks: cheap but unsafe.
  Single overlap check before insert/update: better, but race-prone.
  Transaction + advisory lock + overlap re-check at workflow boundaries: more code, but correct under concurrency.
- Choice: Transaction + lock + overlap re-check.
- Why this won: `src/services/bookingService.ts` can safely handle simultaneous approval or payment attempts for the same listing.
- What junior/mid/senior engineers notice:
  Junior: “I need a server-side check too.”
  Mid: “The overlap query should live in the same transaction as the write.”
  Senior: “You should re-read after the lock so you are not acting on stale state.”
- Correction (retrospective): under the Serializable isolation used here, the re-read does not see data committed while waiting for the lock. Overbooking is still prevented, but by PostgreSQL's serialization check, and the losing request can receive a 500 instead of a 409. See the claims-vs-code table at the end of this file.

## Stage 5 — UI shell, React Query integration, and flow visibility
- Built: `src/components/listings/listing-search.tsx`, `src/components/bookings/booking-panel.tsx`, `src/components/dashboard/host-inbox.tsx`, `src/components/dashboard/guest-trips.tsx`, and query hooks under `src/hooks/**`.
- Decision: Keep UI components thin and have them call the same REST APIs that tests and docs reference.
- Why: Learning is easier when the user-facing flow and backend request lifecycle are the same flow.

## Stage 6 — Tests and learning docs
- Built: `src/tests/*.test.ts` plus every file under `docs/architecture` and `docs/learning`.
- Decision: Write a small but high-signal test set around permission, validation, state transitions, and owner scoping.
- Why: Those are the failure modes most likely to cause real production incidents in this codebase.

## PR Slices

### Slice 1 — Domain and persistence foundation
- Purpose: Establish the core data model for listings, bookings, pricing, payments, reviews, and audit logs.
- Files containing novel logic: `prisma/schema.prisma`, `prisma/migrations/0001_init/migration.sql`, `prisma/seed.ts`
- Reviewer checks:
  `prisma/schema.prisma`: verify the booking-related models store enough data to keep historical totals stable.
  `prisma/schema.prisma`: verify `Payment.bookingId` and `Review.bookingId` are unique so one booking cannot create duplicate downstream records.
  `prisma/seed.ts`: verify seeded statuses and demo actors align with the dashboard flows.
- Stronger reviewer concern a junior might miss: A schema that stores only current listing prices would silently rewrite booking history later.

### Slice 2 — Auth, RBAC, and request boundary setup
- Purpose: Make session resolution, role checks, validation, and error mapping explicit before business workflows grow.
- Files containing novel logic: `src/lib/auth/session.ts`, `src/lib/guards/authorization.ts`, `src/lib/http/api.ts`, `src/lib/validation/common.ts`, `src/lib/validation/bookingSchemas.ts`, `src/app/api/session/route.ts`
- Reviewer checks:
  `src/lib/auth/session.ts`: verify the trusted identity comes from a repository lookup, not directly from a header.
  `src/lib/guards/authorization.ts`: verify ownership and role checks are separated.
  `src/lib/http/api.ts`: verify `AppError` and `ZodError` mapping keeps response shapes consistent.
- Stronger reviewer concern a junior might miss: If routes start bypassing these helpers later, auth and validation become inconsistent fast.

### Slice 3 — Search, listing reads, and pricing previews
- Purpose: Build search and listing detail flows on top of a service/repository split.
- Files containing novel logic: `src/repositories/listingRepository.ts`, `src/services/listingService.ts`, `src/lib/pricing/pricingEngine.ts`, `src/app/api/listings/route.ts`, `src/app/api/listings/[listingId]/availability/route.ts`
- Reviewer checks:
  `src/repositories/listingRepository.ts`: verify the include graph loads enough related data for availability logic without an N+1 read loop.
  `src/services/listingService.ts`: verify approved/paid bookings and availability blocks are both treated as unavailable.
  `src/lib/pricing/pricingEngine.ts`: verify seasonal adjustments apply per night, not once per stay.
- Stronger reviewer concern a junior might miss: Search correctness and booking correctness must use the same availability model or users will see impossible inventory.

### Slice 4 — Booking workflow, concurrency, and refunds
- Purpose: Make booking creation, approval, payment, cancellation, and rejection safe under concurrency.
- Files containing novel logic: `src/services/bookingService.ts`, `src/services/bookingStateMachine.ts`, `src/services/paymentService.ts`, `src/services/cancellationService.ts`, `src/repositories/bookingRepository.ts`, `src/app/api/bookings/[bookingId]/approve/route.ts`, `src/app/api/bookings/[bookingId]/pay/route.ts`, `src/app/api/bookings/[bookingId]/cancel/route.ts`
- Reviewer checks:
  `src/services/bookingService.ts`: around each transaction, verify the code locks the listing, re-reads the booking, and then validates the transition.
  `src/repositories/bookingRepository.ts`: verify `findOverlappingBlockingBooking()` uses `checkIn < other.checkOut` and `checkOut > other.checkIn`.
  `src/services/cancellationService.ts`: verify refunds use booking-stored totals and do not refund service fees by mistake.
- Stronger reviewer concern a junior might miss: Locking after the first read is not enough unless the workflow re-reads state under the lock.

### Slice 5 — Dashboards, tests, and code-anchored learning docs
- Purpose: Expose the workflows through UI, then lock the riskiest behaviors down with tests and trace docs.
- Files containing novel logic: `src/components/dashboard/host-inbox.tsx`, `src/components/dashboard/guest-trips.tsx`, `src/tests/auth-permission-enforcement.test.ts`, `src/tests/data-isolation.test.ts`, `docs/architecture/request-lifecycle.md`, `docs/learning/flow-traces.md`
- Reviewer checks:
  `src/components/dashboard/host-inbox.tsx`: verify the UI only invokes route actions and does not re-implement business logic locally.
  `src/tests/auth-permission-enforcement.test.ts`: verify the failure occurs before any host-scoped repository read.
  `docs/learning/flow-traces.md`: verify the named functions match the actual code paths.
- Stronger reviewer concern a junior might miss: Documentation that is not anchored to function names goes stale almost immediately.

## Retrospective: claims vs code

Each claim made in the stages and slices above, checked against the source. Finding numbers refer to `docs/architecture/README.md`.

| Claim in this journal | Holds? | Evidence |
| --- | --- | --- |
| Stage 1: Prisma chosen for "explicit isolation levels" | Yes | four `Serializable` transactions, `src/services/bookingService.ts:135,191,261,345` |
| Stage 2: money, pricing and audit are first-class tables | Yes | `prisma/schema.prisma:108-206` |
| Stage 3: "auth explicit in every route" | Partly. Every protected route calls `getSessionUser()`, but the identity is taken from a client header | `src/lib/auth/session.ts:22-25` (F2) |
| Stage 4: transaction + lock + re-check is "correct under concurrency" | Overbooking is prevented, but not by the mechanism described: the re-read sees the pre-lock snapshot, and a losing race often ends as a 500 serialization failure rather than a 409 | `bookingService.ts:143,151,153`; `src/lib/http/api.ts:45-53` (F3) |
| Stage 4, senior quote: "re-read after the lock so you are not acting on stale state" | Not under Serializable isolation, where the snapshot is fixed by the first statement | same as above |
| Stage 6: tests cover permission, validation, state transitions, owner scoping | Yes, one test each; the validation test cannot load | `src/tests/*.test.ts` (F1) |
| Slice 1: verify `Payment.bookingId` and `Review.bookingId` are unique | Yes | `schema.prisma:167,180` |
| Slice 2: `runRoute` keeps response shapes consistent | For `ZodError` and `AppError` only; Prisma and JSON-parse errors become a bare 500 | `api.ts:23-53` |
| Slice 3: search avoids an N+1 loop | Yes, one `findMany` with includes; at the cost of loading every booking of every listing | `src/repositories/listingRepository.ts:76-105` |
| Slice 3: approved/paid bookings and blocks are both treated as unavailable in search | Yes | `src/services/listingService.ts:56-64` |
| Slice 3: seasonal adjustments apply per night | Yes, and percentage rules round per night | `src/lib/pricing/pricingEngine.ts:41-62` |
| Slice 4: overlap uses `checkIn < other.checkOut` and `checkOut > other.checkIn` | Yes | `src/repositories/bookingRepository.ts:68-73` |
| Slice 4: refunds use stored totals and never refund the service fee | Yes | `src/services/cancellationService.ts:26-37` |
| Slice 4: cancellation is "safe" | The state change is; the refund record is lossy (F5), host cancellations use the guest policy (F7), and stays can be cancelled after checkout (F6) | `bookingService.ts:285-319` |
| Slice 5: docs anchored to function names stay accurate | Mostly. The ER diagram showed `Booking ||--|| Payment` (it is optional), and several traces showed routes returning 200/400 that cannot currently load; both have been corrected | `docs/architecture/domain-model.md`, `request-lifecycle.md` |

What was not built, though the schema or comments suggest it: a way to create availability blocks or pricing rules, a `COMPLETED` transition, listing archiving, payment voiding, real authentication, a `.env.example`, and any database-backed test.
