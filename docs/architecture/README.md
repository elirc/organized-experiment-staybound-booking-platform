# StayBound Architecture

StayBound is a Next.js App Router application for searching listings, requesting bookings, approving stays, capturing mock payments, applying cancellation policies, and creating post-stay reviews. The backend is intentionally service-led: route handlers in `src/app/api/**/route.ts` validate input and resolve the actor, services in `src/services/*.ts` own workflow rules, and repositories in `src/repositories/*.ts` own Prisma access.

The stack stays close to the requested default: `Next.js + React + TypeScript + PostgreSQL + Prisma + Tailwind + Zod + React Query + REST`. Prisma was chosen over Drizzle because `src/services/bookingService.ts` relies on explicit transactions, relational includes, and a readable generated client while teaching service/repository boundaries. REST was chosen over tRPC because route-by-route files such as `src/app/api/bookings/route.ts` and `src/app/api/bookings/[bookingId]/approve/route.ts` make validation, auth, and lifecycle tracing easier for a learning-oriented codebase.

Multi-tenancy is intentionally not included. The current domain is a consumer marketplace, and the main isolation boundary is actor ownership, enforced in `src/services/bookingService.ts`, `src/services/reviewService.ts`, and `src/repositories/bookingRepository.ts`. The file `docs/architecture/auth-and-permissions.md` calls out what would need to change to introduce tenant scoping later.

## Folder map

- `src/app`
  The Next.js entrypoints. Examples: `src/app/page.tsx` renders the search shell, `src/app/listings/[listingId]/page.tsx` renders a listing detail page, and `src/app/api/bookings/route.ts` is the booking creation API boundary.
- `src/components`
  Thin UI pieces. `src/components/listings/listing-search.tsx` fires search queries, `src/components/bookings/booking-panel.tsx` posts booking requests, and `src/components/dashboard/host-inbox.tsx` triggers host approval and cancellation actions.
- `src/hooks`
  React Query wrappers over REST APIs. `src/hooks/useListings.ts` calls `GET /api/listings`, `src/hooks/useCreateBooking.ts` posts to `POST /api/bookings`, and `src/hooks/useHostInbox.ts`/`src/hooks/useGuestTrips.ts` read dashboard data.
- `src/lib`
  Shared boundaries and cross-cutting concerns. `src/lib/auth/session.ts` resolves the actor, `src/lib/guards/authorization.ts` centralizes permission checks, `src/lib/validation/*.ts` defines Zod schemas, and `src/lib/pricing/pricingEngine.ts` calculates booking totals.
- `src/services`
  Business logic owners. `src/services/listingService.ts` handles search and availability shaping, `src/services/bookingService.ts` owns the booking lifecycle, `src/services/bookingStateMachine.ts` defines valid status transitions, and `src/services/reviewService.ts` enforces post-stay review rules.
- `src/repositories`
  Database access only. `src/repositories/listingRepository.ts` performs listing reads with calendar relations, `src/repositories/bookingRepository.ts` performs overlap checks and payment writes, and `src/repositories/auditRepository.ts` keeps audit logs in the same transaction as workflow changes.
- `prisma`
  Data model and database bootstrap. `prisma/schema.prisma` defines the domain model, `prisma/migrations/0001_init/migration.sql` defines the initial PostgreSQL schema, and `prisma/seed.ts` creates demo users and seed data.
- `src/tests`
  Purposeful tests around invariants. `src/tests/auth-permission-enforcement.test.ts` guards host-route authorization and `src/tests/data-isolation.test.ts` guards owner scoping.
