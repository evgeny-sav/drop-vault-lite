import { ProblemException } from '../common/problem.js';

/** Opaque keyset cursor over a (time, id) sort key (ADR-0011): offers (opensAt, id), purchases (createdAt, id). */
export interface KeysetCursor {
  at: Date;
  id: string;
}

export function encodeCursor(c: KeysetCursor): string {
  return Buffer.from(JSON.stringify({ o: c.at.toISOString(), i: c.id })).toString('base64url');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function decodeCursor(raw: string): KeysetCursor {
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
      return { at: opensAt, id: parsed.i };
    }
  } catch {
    // fall through
  }
  throw new ProblemException(400, 'INVALID_CURSOR', 'Invalid cursor');
}
