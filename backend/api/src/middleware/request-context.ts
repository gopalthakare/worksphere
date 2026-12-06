import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,100}$/;

export const requestContext: RequestHandler = (req, res, next) => {
  const incomingId = req.header('x-request-id');
  const requestId = incomingId && REQUEST_ID_PATTERN.test(incomingId)
    ? incomingId
    : randomUUID();

  res.locals.requestId = requestId;
  res.setHeader('x-request-id', requestId);
  next();
};
