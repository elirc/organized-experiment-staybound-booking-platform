/**
 * What this file does:
 * Resolves the current demo session from request headers or cookies and returns the authenticated actor.
 * What calls it:
 * Route handlers such as src/app/api/bookings/route.ts and server components that need user context.
 * What it calls:
 * next/headers readers plus src/repositories/userRepository.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Treating a raw user id from a header as a trusted session without loading the actual user record.
 */
import type { User } from "@prisma/client";
import { cookies, headers } from "next/headers";

import { AuthenticationError } from "@/lib/http/errors";
import { userRepository } from "@/repositories/userRepository";

export type SessionUser = Pick<User, "id" | "email" | "name" | "role">;

export async function getSessionUser(): Promise<SessionUser> {
  const headerStore = await headers();
  const cookieStore = await cookies();
  const userId =
    headerStore.get("x-demo-user-id") ??
    cookieStore.get("demo_user_id")?.value ??
    process.env.DEMO_DEFAULT_USER_ID;

  if (!userId) {
    throw new AuthenticationError();
  }

  const user = await userRepository.findSessionUserById(userId);

  if (!user) {
    throw new AuthenticationError("Session user no longer exists");
  }

  return user;
}

// ⚠️ SENIOR NOTE: The trusted boundary is the loaded user record, not the transport header value.
