import { ProblemException } from '../common/problem.js';

/** Opaque cursor over the offer sort key (opensAt, id) ascending (ADR-0011). base64url JSON; never trusted blindly. */
export interface OfferCursor {
  opensAt: Date;
  id: string;
}

export function encodeCursor(c: OfferCursor): string {
  return Buffer.from(JSON.stringify({ o: c.opensAt.toISOString(), i: c.id })).toString('base64url');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function decodeCursor(raw: string): OfferCursor {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as {
      o?: unknown;
      i?: unknown;
    };
    const opensAt = typeof parsed.o === 'string' ? new Date(parsed.o) : null;
    if (
      opensAt &&
      !Number.isNaN(opensAt.getTime()) &&
      typeof parsed.i === 'string' &&
      UUID.test(parsed.i)
    ) {
      return { opensAt, id: parsed.i };
    }
  } catch {
    // fall through
  }
  throw new ProblemException(400, 'INVALID_CURSOR', 'Invalid cursor');
}
