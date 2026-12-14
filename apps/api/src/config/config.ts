// Environment configuration with defaults matching docs/sdd/README.md section 7.
function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Env ${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Env ${name} is required`);
  return value;
}

export interface AppConfig {
  port: number;
  databaseUrl: string;
  reservationTtlMinutes: number;
  sweepIntervalMs: number;
  sessionTtlHours: number;
  /** Set the Secure flag on the session cookie. Off for local http; turn on behind HTTPS. */
  cookieSecure: boolean;
  /** Run the interval sweeper / drop-opener. Tests turn it off and call SchedulerService.runOnce() themselves. */
  schedulerEnabled: boolean;
  /** Max pooled DB connections (pg Pool `max`). */
  dbPoolMax: number;
  /** api → PSP base URL (compose network). */
  pspInternalUrl: string;
  /** HMAC secret shared with the PSP for webhook signatures. */
  pspWebhookSecret: string;
  /** Where the PSP sends the browser back after paying (the web app). */
  webPublicUrl: string;
  /** Browser origins allowed to open a realtime socket. Default: the web app's origin (ADR-0012). */
  realtimeAllowedOrigins: string[];
}

export function loadConfig(): AppConfig {
  return {
    port: int('PORT', 3000),
    databaseUrl: required('DATABASE_URL'),
    reservationTtlMinutes: int('RESERVATION_TTL_MINUTES', 5),
    sweepIntervalMs: int('SWEEP_INTERVAL_MS', 1000),
    sessionTtlHours: int('SESSION_TTL_HOURS', 24),
    cookieSecure: process.env.COOKIE_SECURE === 'true',
    schedulerEnabled: process.env.SCHEDULER_ENABLED !== 'false',
    dbPoolMax: int('DB_POOL_MAX', 10),
    pspInternalUrl: process.env.PSP_INTERNAL_URL ?? 'http://localhost:4000',
    pspWebhookSecret: process.env.PSP_WEBHOOK_SECRET ?? 'dev-webhook-secret-change-me',
    webPublicUrl: process.env.WEB_PUBLIC_URL ?? 'http://localhost:8080',
    realtimeAllowedOrigins: (
      process.env.REALTIME_ALLOWED_ORIGINS ??
      new URL(process.env.WEB_PUBLIC_URL ?? 'http://localhost:8080').origin
    )
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
