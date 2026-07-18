/**
 * What this file does:
 * Encapsulates user reads needed by auth and relationship-oriented services.
 * What calls it:
 * src/lib/auth/session.ts and src/services/reviewService.ts.
 * What it calls:
 * The Prisma client from src/lib/db/prisma.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Pulling back whole user records including fields the caller does not need.
 */
import { prisma } from "@/lib/db/prisma";

export const userRepository = {
  findSessionUserById(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
    });
  },

  findById(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
    });
  },
};

// ⚠️ SENIOR NOTE: Session lookups intentionally project only identity fields so auth cannot accidentally depend on unrelated columns.
