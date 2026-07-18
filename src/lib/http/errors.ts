/**
 * What this file does:
 * Defines domain-aware HTTP errors so route handlers can stay thin and still return predictable status codes.
 * What calls it:
 * Services, guards, and auth utilities across src/services and src/lib/guards.
 * What it calls:
 * Native Error only.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Throwing generic errors everywhere and losing the distinction between validation, auth, and concurrency failures.
 */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Authentication required") {
    super(message, 401, "AUTH_REQUIRED");
  }
}

export class AuthorizationError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super(message, 403, "FORBIDDEN");
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, "VALIDATION_ERROR", details);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 409, "CONFLICT", details);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, 404, "NOT_FOUND");
  }
}

// ⚠️ SENIOR NOTE: Concurrency bugs often show up as generic 500s unless conflict-style errors are modeled explicitly.
