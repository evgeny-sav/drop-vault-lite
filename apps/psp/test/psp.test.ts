import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PaymentWebhook } from '@dropvault/shared';
import { createPspApp, type PspApp } from '../src/app.js';
import type { PspConfig } from '../src/config.js';
import { signBody } from '../src/signature.js';

const SECRET = 'test-secret';
const ORDER_ID = '2b0c8f4e-5d0a-4f43-9a51-0d3c3a1f6b11';

interface Received {
  body: string;
  signature: string | undefined;
}

/** A stand-in for the store's webhook endpoint that answers with the queued statuses (then 200). */
class FakeStore {
  received: Received[] = [];
  statuses: number[] = [];
  private server!: Server;
  url = '';

  async start() {
    this.server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        this.received.push({
          body,
          signature: req.headers['x-psp-signature'] as string | undefined,
        });
        res.writeHead(this.statuses.shift() ?? 200, { 'content-type': 'application/json' });
        res.end('{}');
      });
    });
    await new Promise<void>((r) => this.server.listen(0, r));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/webhooks/payments`;
  }

  events(): PaymentWebhook[] {
    return this.received.map((r) => JSON.parse(r.body) as PaymentWebhook);
  }

  stop() {
    return new Promise((r) => this.server.close(r));
  }
}

let store: FakeStore;
let psp: PspApp;
let pspServer: Server;
let base: string;

async function start(overrides: Partial<PspConfig> = {}) {
  psp = createPspApp(
    {
      port: 0,
      publicUrl: 'http://psp.test',
      webhookUrl: store.url,
      webhookSecret: SECRET,
      maxAttempts: 3,
      retryBaseMs: 10,
      firstAttemptWaitMs: 2000,
      failRefunds: false,
      ...overrides,
    },
    () => {},
  );
  pspServer = await new Promise<Server>((r) => {
    const s = psp.app.listen(0, () => r(s));
  });
  base = `http://127.0.0.1:${(pspServer.address() as AddressInfo).port}`;
}

async function createPayment(): Promise<string> {
  const res = await fetch(`${base}/payments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      orderId: ORDER_ID,
      amount: { amountCents: 499, currency: 'USD' },
      returnUrl: `http://web.test/orders/${ORDER_ID}`,
    }),
  });
  expect(res.status).toBe(201);
  const { paymentId, payUrl } = (await res.json()) as { paymentId: string; payUrl: string };
  expect(payUrl).toBe(`http://psp.test/pay/${paymentId}`);
  return paymentId;
}

function complete(paymentId: string, form: Record<string, string>) {
  return fetch(`${base}/pay/${paymentId}/complete`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString(),
    redirect: 'manual',
  });
}

const until = async (check: () => boolean) => {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((r) => setTimeout(r, 10));
};

beforeEach(async () => {
  store = new FakeStore();
  await store.start();
});

afterEach(async () => {
  await new Promise((r) => pspServer.close(r));
  await store.stop();
});

describe('mock PSP', () => {
  it('rejects an invalid create-payment request', async () => {
    await start();
    const res = await fetch(`${base}/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderId: 'nope', amount: { amountCents: -1, currency: 'usd' } }),
    });
    expect(res.status).toBe(400);
  });

  it('serves the pay page, then sends a signed webhook and redirects to returnUrl', async () => {
    await start();
    const paymentId = await createPayment();
    const page = await fetch(`${base}/pay/${paymentId}`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('4.99 USD');

    const res = await complete(paymentId, { outcome: 'succeed' });
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`http://web.test/orders/${ORDER_ID}`);

    expect(store.received).toHaveLength(1);
    const [delivery] = store.received;
    expect(delivery!.signature).toBe(signBody(SECRET, delivery!.body));
    expect(store.events()[0]).toMatchObject({
      type: 'payment.succeeded',
      paymentId,
      orderId: ORDER_ID,
      amount: { amountCents: 499, currency: 'USD' },
    });
  });

  it('sends payment.failed for the Fail button, and a payment completes only once', async () => {
    await start();
    const paymentId = await createPayment();
    expect((await complete(paymentId, { outcome: 'fail' })).status).toBe(303);
    expect(store.events()[0]!.type).toBe('payment.failed');
    expect((await complete(paymentId, { outcome: 'succeed' })).status).toBe(404);
    expect(store.received).toHaveLength(1);
  });

  it('"deliver twice" sends the same event (same eventId) two times', async () => {
    await start();
    const paymentId = await createPayment();
    await complete(paymentId, { outcome: 'succeed', deliverTwice: 'true' });
    const events = store.events();
    expect(events).toHaveLength(2);
    expect(events[1]).toEqual(events[0]);
  });

  it('redelivers the same event on a non-2xx reply until it gets a 2xx', async () => {
    await start();
    store.statuses = [502, 502];
    const paymentId = await createPayment();
    await complete(paymentId, { outcome: 'succeed' });
    await until(() => store.received.length >= 3);
    const ids = store.events().map((e) => e.eventId);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(1);
  });

  it('gives up after maxAttempts', async () => {
    await start();
    store.statuses = [500, 500, 500, 500, 500];
    const paymentId = await createPayment();
    await complete(paymentId, { outcome: 'succeed' });
    await until(() => store.received.length >= 3);
    await new Promise((r) => setTimeout(r, 100));
    expect(store.received).toHaveLength(3);
  });

  it('refunds a succeeded payment, and refunding twice is a no-op', async () => {
    await start();
    const paymentId = await createPayment();
    const refund = () => fetch(`${base}/payments/${paymentId}/refund`, { method: 'POST' });
    expect((await refund()).status).toBe(409);
    await complete(paymentId, { outcome: 'succeed' });
    expect((await refund()).status).toBe(200);
    expect((await refund()).status).toBe(200);
    expect(psp.payments.get(paymentId)!.refunded).toBe(true);
    expect((await fetch(`${base}/payments/pay_unknown/refund`, { method: 'POST' })).status).toBe(
      404,
    );
  });

  it('fails refunds when PSP_FAIL_REFUNDS is on', async () => {
    await start({ failRefunds: true });
    const paymentId = await createPayment();
    await complete(paymentId, { outcome: 'succeed' });
    const res = await fetch(`${base}/payments/${paymentId}/refund`, { method: 'POST' });
    expect(res.status).toBe(503);
    expect(psp.payments.get(paymentId)!.refunded).toBe(false);
  });
});
