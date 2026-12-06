import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { ApiError } from './api-error';

/** Validate and replace req.body with the parsed, typed value from a Zod schema. */
export function validateBody<TSchema extends ZodType>(schema: TSchema): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(new ApiError(
        400,
        'VALIDATION_ERROR',
        'Request body did not pass validation.',
        result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
          code: issue.code,
        })),
      ));
      return;
    }

    req.body = result.data;
    next();
  };
}
