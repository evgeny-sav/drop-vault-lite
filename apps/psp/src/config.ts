export interface PspConfig {
  port: number;
  /** Base URL the player's browser uses to reach the pay page. */
  publicUrl: string;
  /** Where signed webhooks are POSTed (the store's /webhooks/payments). */
  webhookUrl: string;
  webhookSecret: string;
  /** Total delivery attempts per webhook event, the first one included. */
  maxAttempts: number;
  /** Backoff before attempt n+1 is retryBaseMs * 2^(n-1). */
  retryBaseMs: number;
  /** How long the pay page waits for the first delivery before redirecting anyway. */
  firstAttemptWaitMs: number;
  /** Demo switch: refunds answer 503, so the store leaves the order REFUND_PENDING. */
  failRefunds: boolean;
}

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer`);
  return n;
}

export function loadConfig(): PspConfig {
  const port = int('PORT', 4000);
  return {
    port,
    publicUrl: process.env.PSP_PUBLIC_URL ?? `http://localhost:${port}`,
    webhookUrl: process.env.PSP_WEBHOOK_URL ?? 'http://localhost:3000/api/v1/webhooks/payments',
    webhookSecret: process.env.PSP_WEBHOOK_SECRET ?? 'dev-webhook-secret-change-me',
    maxAttempts: int('PSP_WEBHOOK_MAX_ATTEMPTS', 5),
    retryBaseMs: int('PSP_WEBHOOK_RETRY_BASE_MS', 1000),
    firstAttemptWaitMs: int('PSP_FIRST_ATTEMPT_WAIT_MS', 5000),
    failRefunds: process.env.PSP_FAIL_REFUNDS === 'true',
  };
}
