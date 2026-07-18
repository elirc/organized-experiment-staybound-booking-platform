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
