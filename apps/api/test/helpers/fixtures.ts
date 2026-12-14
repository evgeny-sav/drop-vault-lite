import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { hashToken } from '../../src/auth/auth.service.js';
import { signBody } from '../../src/webhooks/signature.js';
import type { TestApp } from './test-app.js';

const HOUR = 3_600_000;

/** Players created directly in the DB (no bcrypt, no login round-trip), each with a session cookie. */
export async function createPlayers(
  t: TestApp,
  count: number,
  prefix = 'p',
): Promise<{ id: string; cookie: string }[]> {
  const run = randomBytes(4).toString('hex');
  const players = Array.from({ length: count }, (_, i) => ({
    id: randomUUID(),
    username: `${prefix}-${run}-${i}`,
    displayName: `Player ${i}`,
    passwordHash: 'not-used',
  }));
  await t.prisma.player.createMany({ data: players });
  const tokens = players.map(() => randomBytes(32).toString('base64url'));
  const expiresAt = new Date(t.clock.now().getTime() + 24 * HOUR);
  await t.prisma.session.createMany({
    data: players.map((p, i) => ({ id: hashToken(tokens[i]!), playerId: p.id, expiresAt })),
  });
  return players.map((p, i) => ({ id: p.id, cookie: `dv_session=${tokens[i]}` }));
}

/** An offer for one test. `opensInMs` is relative to the fake clock (negative = already open). */
export async function createOffer(t: TestApp, stock: number, opensInMs = -60_000): Promise<string> {
  const game = await t.prisma.game.findFirstOrThrow();
  const offer = await t.prisma.offer.create({
    data: {
      gameId: game.id,
      name: `Test offer ${randomBytes(3).toString('hex')}`,
      category: 'SKIN',
      priceCents: 999,
      currency: 'USD',
      opensAt: new Date(t.clock.now().getTime() + opensInMs),
      stock,
      available: stock,
    },
  });
  return offer.id;
}

export function reserve(
  t: TestApp,
  cookie: string,
  offerId: string,
  quantity: number,
  key: string = randomUUID(),
) {
  return request(t.app.getHttpServer())
    .post('/api/v1/reservations')
    .set('Cookie', cookie)
    .set('Idempotency-Key', key)
    .send({ offerId, quantity });
}

export async function stockOf(t: TestApp, offerId: string) {
  return t.prisma.offer.findUniqueOrThrow({
    where: { id: offerId },
    select: { stock: true, available: true, reserved: true, sold: true },
  });
}

export function checkout(
  t: TestApp,
  cookie: string,
  reservationId: string,
  key: string = randomUUID(),
) {
  return request(t.app.getHttpServer())
    .post('/api/v1/orders')
    .set('Cookie', cookie)
    .set('Idempotency-Key', key)
    .send({ reservationId });
}

const WEBHOOK_SECRET = process.env.PSP_WEBHOOK_SECRET ?? 'dev-webhook-secret-change-me';

/** A PSP webhook as the mock PSP would send it, signed over the exact JSON bytes. */
export function paymentEvent(
  order: { id: string; total: { amountCents: number; currency: string } },
  paymentId: string,
  type: 'payment.succeeded' | 'payment.failed',
  eventId = `evt_${randomUUID()}`,
) {
  return {
    eventId,
    type,
    paymentId,
    orderId: order.id,
    amount: order.total,
    occurredAt: new Date().toISOString(),
  };
}

export function sendWebhook(
  t: TestApp,
  event: object,
  secret = WEBHOOK_SECRET,
  raw = JSON.stringify(event),
) {
  return request(t.app.getHttpServer())
    .post('/api/v1/webhooks/payments')
    .set('Content-Type', 'application/json')
    .set('X-PSP-Signature', signBody(secret, raw))
    .send(raw);
}

/** Reserve + checkout in one go; returns what the tests need to drive the webhook. */
export async function reserveAndCheckout(t: TestApp, cookie: string, offerId: string, qty: number) {
  const reservation = (await reserve(t, cookie, offerId, qty).expect(201)).body as { id: string };
  const res = await checkout(t, cookie, reservation.id).expect(201);
  const order = res.body.order as { id: string; total: { amountCents: number; currency: string } };
  const payUrl = res.body.payUrl as string;
  return { reservationId: reservation.id, order, paymentId: payUrl.split('/').pop()! };
}
