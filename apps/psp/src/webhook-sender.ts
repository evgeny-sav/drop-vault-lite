import type { PaymentWebhook } from '@dropvault/shared';
import { signBody } from './signature.js';

export interface SenderOptions {
  webhookUrl: string;
  webhookSecret: string;
  maxAttempts: number;
  retryBaseMs: number;
  log?: (line: string) => void;
}

export interface Delivery {
  /** Settles after the first attempt: true when the store answered 2xx. */
  firstAttempt: Promise<boolean>;
  /** Settles when the event is delivered or the attempts run out. */
  done: Promise<boolean>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Delivers a signed webhook and, on anything but 2xx, redelivers the same event (same eventId)
 * with exponential backoff. The queue lives only in this process: a restart loses pending retries,
 * which is the cut documented in README "What we cut" and ADR-0005.
 */
export class WebhookSender {
  private readonly log: (line: string) => void;

  constructor(private readonly opts: SenderOptions) {
    this.log = opts.log ?? ((line) => console.log(line));
  }

  deliver(event: PaymentWebhook): Delivery {
    const body = JSON.stringify(event);
    const signature = signBody(this.opts.webhookSecret, body);
    let resolveFirst!: (ok: boolean) => void;
    const firstAttempt = new Promise<boolean>((resolve) => (resolveFirst = resolve));

    const done = (async () => {
      for (let attempt = 1; attempt <= this.opts.maxAttempts; attempt++) {
        const ok = await this.post(body, signature, event, attempt);
        if (attempt === 1) resolveFirst(ok);
        if (ok) return true;
        if (attempt < this.opts.maxAttempts)
          await sleep(this.opts.retryBaseMs * 2 ** (attempt - 1));
      }
      this.log(`webhook ${event.eventId}: gave up after ${this.opts.maxAttempts} attempts`);
      return false;
    })();

    return { firstAttempt, done };
  }

  private async post(
    body: string,
    signature: string,
    event: PaymentWebhook,
    attempt: number,
  ): Promise<boolean> {
    try {
      const res = await fetch(this.opts.webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-psp-signature': signature },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      const text = await res.text();
      this.log(
        `webhook ${event.eventId} (${event.type}) attempt ${attempt}: HTTP ${res.status} ${text}`,
      );
      return res.ok;
    } catch (err) {
      this.log(`webhook ${event.eventId} attempt ${attempt}: ${(err as Error).message}`);
      return false;
    }
  }
}
