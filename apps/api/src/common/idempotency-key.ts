import { type ExecutionContext, createParamDecorator } from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { Request } from 'express';
import { ProblemException } from './problem.js';

/** Required `Idempotency-Key` header: a client-generated UUID, one per user action (ADR-0010). */
export const IdempotencyKey = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const value = ctx.switchToHttp().getRequest<Request>().header('idempotency-key');
  if (!value) {
    throw new ProblemException(
      400,
      'MISSING_IDEMPOTENCY_KEY',
      'Idempotency-Key header is required',
    );
  }
  if (!isUUID(value)) {
    throw new ProblemException(400, 'VALIDATION_FAILED', 'Validation failed', undefined, [
      { field: 'Idempotency-Key', message: 'Idempotency-Key must be a UUID' },
    ]);
  }
  return value.toLowerCase();
});
