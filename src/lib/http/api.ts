/**
 * What this file does:
 * Wraps Next route handlers with consistent error mapping so validation and permission failures are returned cleanly.
 * What calls it:
 * Route handlers under src/app/api/**/route.ts.
 * What it calls:
 * next/server helpers and AppError types from src/lib/http/errors.ts.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Duplicating try/catch logic in every route and returning inconsistent JSON shapes across endpoints.
 */
import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { AppError } from "@/lib/http/errors";

export type RouteHandler<T = unknown> = () => Promise<T>;

export async function runRoute<T>(handler: RouteHandler<T>) {
  try {
    const result = await handler();
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Invalid request payload",
          code: "VALIDATION_ERROR",
          issues: error.flatten(),
        },
        { status: 400 },
      );
    }

    if (error instanceof AppError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          details: error.details,
        },
        { status: error.statusCode },
      );
    }

    console.error(error);

    return NextResponse.json(
      {
        error: "Unexpected server error",
        code: "INTERNAL_SERVER_ERROR",
      },
      { status: 500 },
    );
  }
}

// ⚠️ SENIOR NOTE: Standardized error envelopes become load-bearing once several clients depend on the same API contract.
