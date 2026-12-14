import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createOffer,
  createPlayers,
  paymentEvent,
  reserveAndCheckout,
  sendWebhook,
  stockOf,
} from './helpers/fixtures.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

/**
 * Required proof test 2, duplicate-webhook half (brief section 3, SDD 8.2): a webhook delivered twice gives one order.
 * (The expiry half is in proof-expiry.test.ts.)
 */
describe('PROOF 2b: a webhook delivered twice gives one order', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t?.close();
  });

  it('the same payment.succeeded twice: PROCESSED then DUPLICATE, one PAID order, units sold once', async () => {
    const offerId = await createOffer(t, 10);
    const [p] = await createPlayers(t, 1);
    const { order, paymentId, reservationId } = await reserveAndCheckout(t, p!.cookie, offerId, 2);
    const event = paymentEvent(order, paymentId, 'payment.succeeded');

    const first = await sendWebhook(t, event).expect(200);
    const second = await sendWebhook(t, event).expect(200);

    expect(first.body).toEqual({ result: 'PROCESSED', orderStatus: 'PAID' });
    expect(second.body).toEqual({ result: 'DUPLICATE', orderStatus: 'PAID' });
    expect(await t.prisma.order.count({ where: { reservationId } })).toBe(1);
    expect((await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe(
      'PAID',
    );
    expect(await t.prisma.webhookEvent.count({ where: { orderId: order.id } })).toBe(1);
    expect(await stockOf(t, offerId)).toEqual({ stock: 10, available: 8, reserved: 0, sold: 2 });
  });

  it('five concurrent deliveries of the same event: exactly one is processed', async () => {
    const offerId = await createOffer(t, 10);
    const [p] = await createPlayers(t, 1);
    const { order, paymentId } = await reserveAndCheckout(t, p!.cookie, offerId, 3);
    const event = paymentEvent(order, paymentId, 'payment.succeeded');

    const results = await Promise.all(Array.from({ length: 5 }, () => sendWebhook(t, event)));

    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(results.filter((r) => r.body.result === 'PROCESSED')).toHaveLength(1);
    expect(results.filter((r) => r.body.result === 'DUPLICATE')).toHaveLength(4);
    expect(await stockOf(t, offerId)).toEqual({ stock: 10, available: 7, reserved: 0, sold: 3 });
  });
});
