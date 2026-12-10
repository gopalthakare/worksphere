import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { ApiError } from './api-error';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new ApiError(404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.path} was not found.`));
};

function postgresErrorToApiError(error: unknown): ApiError | undefined {
  if (!error || typeof error !== 'object' || !('code' in error)) return undefined;

  const code = String(error.code);
  if (code === '23505') return new ApiError(409, 'DUPLICATE_RESOURCE', 'A record with those unique values already exists.');
  if (code === '23503') return new ApiError(409, 'RELATED_RECORD_CONFLICT', 'The operation conflicts with a related record.');
  if (code === '23514' || code === '22P02' || code === '22007' || code === '22008' || code === '22001') return new ApiError(400, 'INVALID_DATA', 'The supplied data is not valid.');
  return undefined;
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  void _next;
  const requestId = String(res.locals.requestId ?? 'unknown');
  let apiError: ApiError;

  if (error instanceof ApiError) {
    apiError = error;
  } else if (error instanceof ZodError) {
    apiError = new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed.', error.issues);
  } else if (error instanceof SyntaxError && 'body' in error) {
    apiError = new ApiError(400, 'INVALID_JSON', 'Request body contains invalid JSON.');
  } else if (error && typeof error === 'object' && 'type' in error && error.type === 'entity.too.large') {
    apiError = new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds the allowed size limit.');
  } else {
    apiError = postgresErrorToApiError(error) ?? new ApiError(500, 'INTERNAL_SERVER_ERROR', 'An unexpected server error occurred.');
  }

  if (apiError.statusCode >= 500) {
    console.error(JSON.stringify({
      level: 'error',
      event: 'request_failed',
      requestId,
      message: error instanceof Error ? error.message : 'Unknown error',
    }));
  }

  res.status(apiError.statusCode).json({
    error: {
      code: apiError.code,
      message: apiError.message,
      requestId,
      ...(apiError.details === undefined ? {} : { details: apiError.details }),
    },
    ...(apiError.current === undefined ? {} : { current: apiError.current }),
  });
};
