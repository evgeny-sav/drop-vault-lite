import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SchedulerService } from '../src/scheduler/scheduler.service.js';
import {
  checkout,
  createOffer,
  createPlayers,
  paymentEvent,
  reserve,
  reserveAndCheckout,
  sendWebhook,
  stockOf,
} from './helpers/fixtures.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

const TTL = 5 * 60_000;

describe('checkout and payment webhook', () => {
  let t: TestApp;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t?.close();
  });

  beforeEach(() => {
    t.psp.failCreate = false;
    t.psp.failRefund = false;
  });

  describe('POST /orders (checkout)', () => {
    it('creates one PENDING order with the PSP payUrl; the order is not paid until the webhook', async () => {
      const offerId = await createOffer(t, 5);
      const [p] = await createPlayers(t, 1);
      const r = (await reserve(t, p!.cookie, offerId, 2).expect(201)).body;

      const res = await checkout(t, p!.cookie, r.id).expect(201);
      expect(res.body.order).toMatchObject({
        reservationId: r.id,
        quantity: 2,
        status: 'PENDING',
        paidAt: null,
      });
      expect(res.body.order.total).toEqual({ amountCents: 1998, currency: 'USD' });
      expect(res.body.payUrl).toMatch(/^http:\/\/psp\.test\/pay\/pay_/);
      const payment = t.psp.payments.get(res.body.payUrl.split('/').pop());
      expect(payment?.returnUrl).toBe(`http://localhost:8080/orders/${res.body.order.id}`);

      // The browser coming back from the PSP only reads; nothing confirms the order but the webhook.
      const seen = await http()
        .get(`/api/v1/orders/${res.body.order.id}`)
        .set('Cookie', p!.cookie)
        .expect(200);
      expect(seen.body.status).toBe('PENDING');
      expect(await stockOf(t, offerId)).toMatchObject({ reserved: 2, sold: 0 });
    });

    it('same key → same order (200); another key for the same reservation → 409; key reused elsewhere → 422', async () => {
      const offerId = await createOffer(t, 5);
      const [p] = await createPlayers(t, 1);
      const r1 = (await reserve(t, p!.cookie, offerId, 1).expect(201)).body;
      const key = randomUUID();
      const first = await checkout(t, p!.cookie, r1.id, key).expect(201);
      const replay = await checkout(t, p!.cookie, r1.id, key).expect(200);
      expect(replay.body).toEqual(first.body);

      const again = await checkout(t, p!.cookie, r1.id).expect(409);
      expect(again.body.code).toBe('ALREADY_CHECKED_OUT');

      const other = await createOffer(t, 5);
      const r2 = (await reserve(t, p!.cookie, other, 1).expect(201)).body;
      expect((await checkout(t, p!.cookie, r2.id, key).expect(422)).body.code).toBe(
        'IDEMPOTENCY_KEY_REUSED',
      );
    });

    it('an expired reservation cannot be checked out (409) and its units return', async () => {
      const offerId = await createOffer(t, 5);
      const [p] = await createPlayers(t, 1);
      const r = (await reserve(t, p!.cookie, offerId, 2).expect(201)).body;
      t.clock.advance(TTL);
      expect((await checkout(t, p!.cookie, r.id).expect(409)).body.code).toBe(
        'RESERVATION_NOT_ACTIVE',
      );
      expect(await stockOf(t, offerId)).toEqual({ stock: 5, available: 5, reserved: 0, sold: 0 });
    });

    it("another player's reservation is 404", async () => {
      const offerId = await createOffer(t, 5);
      const [owner, other] = await createPlayers(t, 2);
      const r = (await reserve(t, owner!.cookie, offerId, 1).expect(201)).body;
      await checkout(t, other!.cookie, r.id).expect(404);
    });

    it('PSP down → 502, no order kept, hold still ACTIVE; a retry with the same key then succeeds', async () => {
      const offerId = await createOffer(t, 5);
      const [p] = await createPlayers(t, 1);
      const r = (await reserve(t, p!.cookie, offerId, 1).expect(201)).body;
      const key = randomUUID();

      t.psp.failCreate = true;
      expect((await checkout(t, p!.cookie, r.id, key).expect(502)).body.code).toBe(
        'PAYMENT_PROVIDER_UNAVAILABLE',
      );
      expect(await t.prisma.order.count({ where: { reservationId: r.id } })).toBe(0);
      expect((await t.prisma.reservation.findUniqueOrThrow({ where: { id: r.id } })).status).toBe(
        'ACTIVE',
      );

      t.psp.failCreate = false;
      await checkout(t, p!.cookie, r.id, key).expect(201);
    });
  });

  describe('POST /webhooks/payments', () => {
    it('rejects a missing, wrong or tampered signature with 401 and changes nothing', async () => {
      const offerId = await createOffer(t, 5);
      const [p] = await createPlayers(t, 1);
      const { order, paymentId } = await reserveAndCheckout(t, p!.cookie, offerId, 1);
      const event = paymentEvent(order, paymentId, 'payment.succeeded');

      const wrongSecret = await sendWebhook(t, event, 'not-the-secret').expect(401);
      expect(wrongSecret.body.code).toBe('INVALID_SIGNATURE');
      // Signed over one body, sent with another.
      const signedFor = JSON.stringify(event);
      await http()
        .post('/api/v1/webhooks/payments')
        .set('Content-Type', 'application/json')
        .set(
          'X-PSP-Signature',
          (await import('../src/webhooks/signature.js')).signBody(
            'dev-webhook-secret-change-me',
            signedFor,
          ),
        )
        .send(JSON.stringify({ ...event, type: 'payment.failed' }))
        .expect(401);
      await http().post('/api/v1/webhooks/payments').send(event).expect(401);

      expect((await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe(
        'PENDING',
      );
    });

    it('unknown order → 404; paymentId that is not the order’s → 400', async () => {
      const offerId = await createOffer(t, 5);
      const [p] = await createPlayers(t, 1);
      const { order, paymentId } = await reserveAndCheckout(t, p!.cookie, offerId, 1);
      const unknown = paymentEvent({ ...order, id: randomUUID() }, paymentId, 'payment.succeeded');
      expect((await sendWebhook(t, unknown).expect(404)).body.code).toBe('ORDER_NOT_FOUND');
      await sendWebhook(t, paymentEvent(order, 'pay_someone_else', 'payment.succeeded')).expect(
        400,
      );
    });

    it('payment.failed → order FAILED, hold RELEASED, units back immediately', async () => {
      const offerId = await createOffer(t, 5);
      const [p] = await createPlayers(t, 1);
      const { order, paymentId, reservationId } = await reserveAndCheckout(
        t,
        p!.cookie,
        offerId,
        3,
      );

      const res = await sendWebhook(t, paymentEvent(order, paymentId, 'payment.failed')).expect(
        200,
      );
      expect(res.body).toEqual({ result: 'PROCESSED', orderStatus: 'FAILED' });
      expect(
        (await t.prisma.reservation.findUniqueOrThrow({ where: { id: reservationId } })).status,
      ).toBe('RELEASED');
      expect(await stockOf(t, offerId)).toEqual({ stock: 5, available: 5, reserved: 0, sold: 0 });
    });

    it('a final order ignores later events (IGNORED_FINAL)', async () => {
      const offerId = await createOffer(t, 5);
      const [p] = await createPlayers(t, 1);
      const { order, paymentId } = await reserveAndCheckout(t, p!.cookie, offerId, 1);
      await sendWebhook(t, paymentEvent(order, paymentId, 'payment.succeeded')).expect(200);
      const late = await sendWebhook(t, paymentEvent(order, paymentId, 'payment.failed')).expect(
        200,
      );
      expect(late.body).toEqual({ result: 'IGNORED_FINAL', orderStatus: 'PAID' });
      expect(await stockOf(t, offerId)).toEqual({ stock: 5, available: 4, reserved: 0, sold: 1 });
    });

    it('late success with stock still available: re-taken and PAID (hold EXPIRED)', async () => {
      const offerId = await createOffer(t, 5);
      const [p] = await createPlayers(t, 1);
      const { order, paymentId, reservationId } = await reserveAndCheckout(
        t,
        p!.cookie,
        offerId,
        2,
      );
      t.clock.advance(TTL + 1_000);
      await t.app.get(SchedulerService).runOnce(); // the sweeper got there first
      expect(await stockOf(t, offerId)).toEqual({ stock: 5, available: 5, reserved: 0, sold: 0 });

      const res = await sendWebhook(t, paymentEvent(order, paymentId, 'payment.succeeded')).expect(
        200,
      );
      expect(res.body).toEqual({ result: 'PROCESSED', orderStatus: 'PAID' });
      expect(
        (await t.prisma.reservation.findUniqueOrThrow({ where: { id: reservationId } })).status,
      ).toBe('EXPIRED');
      expect(await stockOf(t, offerId)).toEqual({ stock: 5, available: 3, reserved: 0, sold: 2 });
    });

    it('late success after the units were resold: REFUND_PENDING → refund → REFUNDED; never oversells', async () => {
      const offerId = await createOffer(t, 2);
      const [late, buyer] = await createPlayers(t, 2);
      const { order, paymentId } = await reserveAndCheckout(t, late!.cookie, offerId, 2);
      t.clock.advance(TTL + 1_000);
      await reserve(t, buyer!.cookie, offerId, 2).expect(201); // lazy expiry frees the units; buyer takes them

      const res = await sendWebhook(t, paymentEvent(order, paymentId, 'payment.succeeded')).expect(
        200,
      );
      expect(res.body).toEqual({ result: 'PROCESSED', orderStatus: 'REFUNDED' });
      expect(t.psp.refunds).toContain(paymentId);
      expect(await stockOf(t, offerId)).toEqual({ stock: 2, available: 0, reserved: 2, sold: 0 });
    });

    it('refund fails → 502 and REFUND_PENDING; redelivery of the same event retries the refund', async () => {
      const offerId = await createOffer(t, 1);
      const [late, buyer] = await createPlayers(t, 2);
      const { order, paymentId } = await reserveAndCheckout(t, late!.cookie, offerId, 1);
      t.clock.advance(TTL + 1_000);
      await reserve(t, buyer!.cookie, offerId, 1).expect(201);
      const event = paymentEvent(order, paymentId, 'payment.succeeded');

      t.psp.failRefund = true;
      expect((await sendWebhook(t, event).expect(502)).body.code).toBe('REFUND_FAILED');
      expect((await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe(
        'REFUND_PENDING',
      );
      await sendWebhook(t, event).expect(502); // PSP still failing: still pending, nothing else changes

      t.psp.failRefund = false;
      const retried = await sendWebhook(t, event).expect(200); // same eventId: the retry path, not DUPLICATE
      expect(retried.body).toEqual({ result: 'PROCESSED', orderStatus: 'REFUNDED' });
      expect((await sendWebhook(t, event).expect(200)).body).toEqual({
        result: 'DUPLICATE',
        orderStatus: 'REFUNDED',
      });
      expect(await stockOf(t, offerId)).toEqual({ stock: 1, available: 0, reserved: 1, sold: 0 });
    });
  });

  describe('GET /me/purchases and GET /orders/{id}', () => {
    it("shows only the caller's purchases, newest first, with cursor paging", async () => {
      const offerId = await createOffer(t, 20);
      const [alice, bob] = await createPlayers(t, 2);
      const ids: string[] = [];
      for (let i = 0; i < 3; i++) {
        const offer = i === 0 ? offerId : await createOffer(t, 5);
        const { order, paymentId } = await reserveAndCheckout(t, alice!.cookie, offer, 1);
        await sendWebhook(t, paymentEvent(order, paymentId, 'payment.succeeded')).expect(200);
        ids.push(order.id);
        t.clock.advance(1_000);
      }

      const page1 = await http()
        .get('/api/v1/me/purchases?limit=2')
        .set('Cookie', alice!.cookie)
        .expect(200);
      expect(page1.body.items.map((x: { orderId: string }) => x.orderId)).toEqual([ids[2], ids[1]]);
      expect(page1.body.items[0]).toMatchObject({
        quantity: 1,
        status: 'PAID',
        offer: { gameName: expect.any(String) },
      });
      const page2 = await http()
        .get(`/api/v1/me/purchases?limit=2&cursor=${page1.body.nextCursor}`)
        .set('Cookie', alice!.cookie)
        .expect(200);
      expect(page2.body.items.map((x: { orderId: string }) => x.orderId)).toEqual([ids[0]]);
      expect(page2.body.nextCursor).toBeNull();

      const bobs = await http().get('/api/v1/me/purchases').set('Cookie', bob!.cookie).expect(200);
      expect(bobs.body.items).toEqual([]);
      await http().get(`/api/v1/orders/${ids[0]}`).set('Cookie', bob!.cookie).expect(404);
      await http().get('/api/v1/me/purchases').expect(401);
    });
  });
});
