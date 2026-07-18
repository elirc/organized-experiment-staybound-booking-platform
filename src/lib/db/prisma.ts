/**
 * What this file does:
 * Creates the shared Prisma client used by repositories and services that need database access.
 * What calls it:
 * Repository modules such as src/repositories/listingRepository.ts and src/repositories/bookingRepository.ts.
 * What it calls:
 * PrismaClient from @prisma/client.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Re-creating the Prisma client on every request in development and causing connection churn.
 */
import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __stayboundPrisma: PrismaClient | undefined;
}

export const prisma =
  global.__stayboundPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__stayboundPrisma = prisma;
}

// ⚠️ SENIOR NOTE: If this singleton pattern disappears, hot reload can spawn many clients and exhaust Postgres connections.
