import type { ErrorCode, Problem } from '@dropvault/shared';
import { appConfig } from '../config/appConfig';

/** An API error, carrying the RFC 9457 problem body when the server sent one. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK_ERROR' | 'UNKNOWN',
    message: string,
    readonly problem?: Problem,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: unknown;
  /** Sent as the Idempotency-Key header (POST /reservations, POST /orders). */
  idempotencyKey?: string;
  signal?: AbortSignal;
}

/** fetch for the store API: same-origin cookie, JSON in and out, problem+json turned into ApiError. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.idempotencyKey) headers['idempotency-key'] = options.idempotencyKey;

  let res: Response;
  try {
    res = await fetch(`${appConfig.apiBaseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
      signal: options.signal,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your connection.');
  }

  if (res.status === 204) return undefined as T;
  const body: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const problem = body as Problem | undefined;
    throw new ApiError(
      res.status,
      problem?.code ?? 'UNKNOWN',
      problem?.detail ?? problem?.title ?? `Request failed (HTTP ${res.status})`,
      problem,
    );
  }
  return body as T;
}
