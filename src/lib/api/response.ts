import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AppError, RateLimitError } from '@/lib/db/errors';

export interface ApiSuccessEnvelope<T> {
  ok: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorEnvelope {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export function apiOk<T>(data: T, status = 200, meta?: Record<string, unknown>) {
  const body: ApiSuccessEnvelope<T> = meta ? { ok: true, data, meta } : { ok: true, data };
  return NextResponse.json(body, { status });
}

export function apiError(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json<ApiErrorEnvelope>(
      {
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      },
      {
        status: error.statusCode,
        headers:
          error instanceof RateLimitError ? { 'Retry-After': String(error.retryAfter) } : undefined,
      },
    );
  }

  if (error instanceof SyntaxError) {
    return NextResponse.json<ApiErrorEnvelope>(
      {
        ok: false,
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        },
      },
      { status: 400 },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json<ApiErrorEnvelope>(
      {
        ok: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: error.issues[0]?.message || 'Validation failed',
          details: error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  // Handle MongoDB duplicate key errors safely without exposing internal index structures
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: number }).code === 11000
  ) {
    return NextResponse.json<ApiErrorEnvelope>(
      {
        ok: false,
        error: {
          code: 'DUPLICATE_RECORD',
          message: 'A record with these unique details already exists.',
        },
      },
      { status: 409 },
    );
  }

  // Log safe summary on server without dumping sensitive request bodies or secrets
  const safeMessage = error instanceof Error ? error.message : 'Unexpected server error';
  if (process.env.NODE_ENV !== 'test') {
    // ODM/network error messages can contain record values or connection details.
    console.error('[KAASU_API_ERROR]', error instanceof Error ? error.name : 'UnknownError');
  }

  // Surface known domain errors safely while masking raw database internals
  const isKnownSafeDomainError =
    safeMessage.includes('Database transactions require a MongoDB Replica Set') ||
    safeMessage.includes('MONGODB_URI');

  return NextResponse.json<ApiErrorEnvelope>(
    {
      ok: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: isKnownSafeDomainError
          ? safeMessage
          : 'An unexpected error occurred while processing your request.',
      },
    },
    { status: 500 },
  );
}
