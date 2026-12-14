import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOffer, createPlayers, reserve, stockOf } from './helpers/fixtures.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

const MINUTE = 60_000;

describe('POST /reservations rules', () => {
  let t: TestApp;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t?.close();
  });

  it('a drop cannot be reserved before it opens (409 NOT_OPEN), and can once it does', async () => {
    const offerId = await createOffer(t, 5, 10 * MINUTE);
    const [p] = await createPlayers(t, 1);

    const early = await reserve(t, p!.cookie, offerId, 1).expect(409);
    expect(early.body.code).toBe('NOT_OPEN');
    expect(await stockOf(t, offerId)).toMatchObject({ available: 5, reserved: 0 });

    t.clock.advance(10 * MINUTE);
    await reserve(t, p!.cookie, offerId, 1).expect(201);
  });

  it('all-or-nothing: asking for more than is left reserves nothing', async () => {
    const offerId = await createOffer(t, 2);
    const [p] = await createPlayers(t, 1);
    const res = await reserve(t, p!.cookie, offerId, 3).expect(409);
    expect(res.body).toMatchObject({ code: 'SOLD_OUT', detail: 'Only 2 left' });
    expect(await stockOf(t, offerId)).toEqual({ stock: 2, available: 2, reserved: 0, sold: 0 });
  });

  it('quantity must be 1–3 and offerId a UUID', async () => {
    const offerId = await createOffer(t, 5);
    const [p] = await createPlayers(t, 1);
    for (const quantity of [0, 4, 1.5]) {
      const res = await reserve(t, p!.cookie, offerId, quantity).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    }
    await reserve(t, p!.cookie, 'not-a-uuid', 1).expect(400);
    await reserve(t, p!.cookie, randomUUID(), 1).expect(404); // well-formed but unknown offer
  });

  it('one ACTIVE hold per player per offer (409 ACTIVE_RESERVATION_EXISTS), stock untouched by the refusal', async () => {
    const offerId = await createOffer(t, 10);
    const [p] = await createPlayers(t, 1);
    await reserve(t, p!.cookie, offerId, 1).expect(201);
    const second = await reserve(t, p!.cookie, offerId, 2).expect(409);
    expect(second.body.code).toBe('ACTIVE_RESERVATION_EXISTS');
    expect(await stockOf(t, offerId)).toEqual({ stock: 10, available: 9, reserved: 1, sold: 0 });
  });

  describe('Idempotency-Key', () => {
    it('a retry with the same key returns the same reservation with 200 and takes no extra stock', async () => {
      const offerId = await createOffer(t, 10);
      const [p] = await createPlayers(t, 1);
      const key = randomUUID();
      const first = await reserve(t, p!.cookie, offerId, 2, key).expect(201);
      const retry = await reserve(t, p!.cookie, offerId, 2, key).expect(200);
      expect(retry.body.id).toBe(first.body.id);
      expect(await stockOf(t, offerId)).toMatchObject({ available: 8, reserved: 2 });
    });

    it('parallel duplicates with the same key create one hold', async () => {
      const offerId = await createOffer(t, 10);
      const [p] = await createPlayers(t, 1);
      const key = randomUUID();
      const results = await Promise.all(
        Array.from({ length: 5 }, () => reserve(t, p!.cookie, offerId, 1, key)),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.every((r) => r.status === 201 || r.status === 200)).toBe(true);
      expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
      expect(await stockOf(t, offerId)).toMatchObject({ available: 9, reserved: 1 });
    });

    it('the same key with a different body is 422 IDEMPOTENCY_KEY_REUSED', async () => {
      const offerId = await createOffer(t, 10);
      const [p] = await createPlayers(t, 1);
      const key = randomUUID();
      await reserve(t, p!.cookie, offerId, 1, key).expect(201);
      const res = await reserve(t, p!.cookie, offerId, 2, key).expect(422);
      expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    });

    it('is required and must be a UUID', async () => {
      const offerId = await createOffer(t, 10);
      const [p] = await createPlayers(t, 1);
      const missing = await http()
        .post('/api/v1/reservations')
        .set('Cookie', p!.cookie)
        .send({ offerId, quantity: 1 })
        .expect(400);
      expect(missing.body.code).toBe('MISSING_IDEMPOTENCY_KEY');
      await reserve(t, p!.cookie, offerId, 1, 'abc').expect(400);
    });

    it('keys are per player: two players may use the same key', async () => {
      const offerId = await createOffer(t, 10);
      const [a, b] = await createPlayers(t, 2);
      const key = randomUUID();
      const ra = await reserve(t, a!.cookie, offerId, 1, key).expect(201);
      const rb = await reserve(t, b!.cookie, offerId, 1, key).expect(201);
      expect(ra.body.id).not.toBe(rb.body.id);
    });
  });

  it('requires login', async () => {
    const offerId = await createOffer(t, 1);
    await http()
      .post('/api/v1/reservations')
      .set('Idempotency-Key', randomUUID())
      .send({ offerId, quantity: 1 })
      .expect(401);
  });

  it("GET /reservations/{id}: own reservation only; another player's is 404", async () => {
    const offerId = await createOffer(t, 5);
    const [owner, other] = await createPlayers(t, 2);
    const res = await reserve(t, owner!.cookie, offerId, 1).expect(201);

    const own = await http()
      .get(`/api/v1/reservations/${res.body.id}`)
      .set('Cookie', owner!.cookie)
      .expect(200);
    expect(own.body).toMatchObject({
      id: res.body.id,
      offerId,
      quantity: 1,
      status: 'ACTIVE',
      orderId: null,
    });
    expect(own.body.serverTime).toBe(t.clock.now().toISOString());

    const foreign = await http()
      .get(`/api/v1/reservations/${res.body.id}`)
      .set('Cookie', other!.cookie)
      .expect(404);
    expect(foreign.body.code).toBe('NOT_FOUND');
  });
});
