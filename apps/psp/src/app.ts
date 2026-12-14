import { randomUUID } from 'node:crypto';
import express, { type Express } from 'express';
import type { PaymentWebhook } from '@dropvault/shared';
import type { PspConfig } from './config.js';
import { renderPayPage } from './pay-page.js';
import { PaymentStore } from './payments.js';
import { WebhookSender } from './webhook-sender.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Waits for `promise`, but no longer than `ms`. */
function within<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([
    promise,
    new Promise<undefined>((r) => setTimeout(() => r(undefined), ms).unref()),
  ]);
}

export interface PspApp {
  app: Express;
  payments: PaymentStore;
  sender: WebhookSender;
}

/** The mock PSP (docs/api/psp-openapi.yaml). */
export function createPspApp(
  config: PspConfig,
  log: (line: string) => void = (l) => console.log(l),
): PspApp {
  const payments = new PaymentStore();
  const sender = new WebhookSender({ ...config, log });
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Called by the store at checkout (server to server).
  app.post('/payments', express.json(), (req, res) => {
    const { orderId, amount, returnUrl } = (req.body ?? {}) as Record<string, unknown>;
    const money = amount as { amountCents?: unknown; currency?: unknown } | undefined;
    const valid =
      typeof orderId === 'string' &&
      UUID.test(orderId) &&
      Number.isInteger(money?.amountCents) &&
      (money!.amountCents as number) >= 0 &&
      typeof money?.currency === 'string' &&
      /^[A-Z]{3}$/.test(money.currency) &&
      isHttpUrl(returnUrl);
    if (!valid) {
      res.status(400).json({
        error: 'orderId (uuid), amount {amountCents, currency} and returnUrl are required',
      });
      return;
    }
    const payment = payments.create({
      orderId,
      amount: { amountCents: money.amountCents as number, currency: money.currency as string },
      returnUrl,
    });
    log(`payment ${payment.id} created for order ${orderId}`);
    res
      .status(201)
      .json({ paymentId: payment.id, payUrl: `${config.publicUrl}/pay/${payment.id}` });
  });

  // Called by the store when a late success finds no stock left. Refunding twice is a no-op.
  app.post('/payments/:paymentId/refund', (req, res) => {
    const payment = payments.get(req.params.paymentId);
    if (!payment) {
      res.status(404).json({ error: 'unknown payment' });
      return;
    }
    if (payment.status !== 'SUCCEEDED') {
      res
        .status(409)
        .json({ error: `payment is ${payment.status}, only a succeeded payment can be refunded` });
      return;
    }
    if (config.failRefunds) {
      log(`refund ${payment.id}: failing on purpose (PSP_FAIL_REFUNDS=true)`);
      res.status(503).json({ error: 'refunds are switched off (PSP_FAIL_REFUNDS=true)' });
      return;
    }
    if (!payment.refunded) log(`refund ${payment.id}: refunded`);
    payment.refunded = true;
    res.json({ paymentId: payment.id, refunded: true });
  });

  // The pay page the player's browser is sent to.
  app.get('/pay/:paymentId', (req, res) => {
    const payment = payments.get(req.params.paymentId);
    if (!payment) {
      res.status(404).type('text/plain').send('Unknown payment');
      return;
    }
    res.type('html').send(renderPayPage(payment));
  });

  app.post(
    '/pay/:paymentId/complete',
    express.urlencoded({ extended: false }),
    async (req, res) => {
      const payment = payments.get(req.params.paymentId);
      if (!payment || payment.status !== 'CREATED') {
        res.status(404).type('text/plain').send('Unknown payment, or already completed');
        return;
      }
      const { outcome, deliverTwice } = (req.body ?? {}) as Record<string, unknown>;
      if (outcome !== 'succeed' && outcome !== 'fail') {
        res.status(400).type('text/plain').send('outcome must be succeed or fail');
        return;
      }
      payment.status = outcome === 'succeed' ? 'SUCCEEDED' : 'FAILED';

      const event: PaymentWebhook = {
        eventId: `evt_${randomUUID()}`,
        type: outcome === 'succeed' ? 'payment.succeeded' : 'payment.failed',
        paymentId: payment.id,
        orderId: payment.orderId,
        amount: payment.amount,
        occurredAt: new Date().toISOString(),
      };

      // Wait (briefly) for the first delivery so the store usually knows the result before the player lands back.
      // Further retries carry on in the background. "Deliver twice" sends the same event (same eventId) again.
      const copies = deliverTwice === 'true' || deliverTwice === 'on' ? 2 : 1;
      for (let i = 0; i < copies; i++) {
        await within(sender.deliver(event).firstAttempt, config.firstAttemptWaitMs);
      }
      res.redirect(303, payment.returnUrl);
    },
  );

  return { app, payments, sender };
}
