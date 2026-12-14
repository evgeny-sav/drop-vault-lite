import { createHmac } from 'node:crypto';

/** X-PSP-Signature = hex(HMAC-SHA256(secret, raw request body)). Verified by apps/api/src/webhooks/signature.ts. */
export function signBody(secret: string, rawBody: string): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}
