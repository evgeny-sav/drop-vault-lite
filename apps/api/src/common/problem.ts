import { HttpException } from '@nestjs/common';
import type { ErrorCode } from '@dropvault/shared';

export interface FieldError {
  field: string;
  message: string;
}

/** An error that becomes an RFC 9457 problem+json response with a machine-readable `code` (ADR-0011). */
export class ProblemException extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode,
    readonly title: string,
    readonly detail?: string,
    readonly errors?: FieldError[],
  ) {
    super(title, status);
  }
}
