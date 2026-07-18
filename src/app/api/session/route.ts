/**
 * What this file does:
 * Returns the current authenticated demo session for client components.
 * What calls it:
 * src/hooks/useSession.ts.
 * What it calls:
 * src/lib/auth/session.ts through the shared route wrapper.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Returning untrusted header values instead of the normalized user record loaded by the auth layer.
 */
import { runRoute } from "@/lib/http/api";
import { getSessionUser } from "@/lib/auth/session";

export async function GET() {
  return runRoute(async () => {
    const user = await getSessionUser();

    return {
      data: user,
    };
  });
}

// ⚠️ SENIOR NOTE: The session route exposes only identity fields so client code cannot start depending on privileged user data.
