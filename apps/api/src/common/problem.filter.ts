import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ErrorCode, Problem } from '@dropvault/shared';
import type { Response } from 'express';
import { ProblemException } from './problem.js';

const DEFAULT_CODES: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_FAILED',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHENTICATED',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
};

/** Turns every error into application/problem+json. Unknown errors become a 500 without leaking internals. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const problem = this.toProblem(exception);
    res.status(problem.status).type('application/problem+json').json(problem);
  }

  private toProblem(exception: unknown): Problem {
    if (exception instanceof ProblemException) {
      return {
        type: 'about:blank',
        title: exception.title,
        status: exception.getStatus(),
        code: exception.code,
        ...(exception.detail !== undefined && { detail: exception.detail }),
        ...(exception.errors !== undefined && { errors: exception.errors }),
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      return {
        type: 'about:blank',
        title: exception.message,
        status,
        code: DEFAULT_CODES[status] ?? 'INTERNAL',
      };
    }
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    return { type: 'about:blank', title: 'Internal error', status: 500, code: 'INTERNAL' };
  }
}
