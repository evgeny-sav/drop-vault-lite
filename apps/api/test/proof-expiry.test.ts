import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SchedulerService } from '../src/scheduler/scheduler.service.js';
import { createOffer, createPlayers, reserve, stockOf } from './helpers/fixtures.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

const MINUTE = 60_000;
const TTL = 5 * MINUTE; // RESERVATION_TTL_MINUTES default

/**
 * Required proof test 2, expiry half (brief section 3, SDD 8.2): with a controlled clock and no real waiting,
 * an unpaid reservation expires and its units return. (The duplicate-webhook half lands with checkout.)
 */
describe('PROOF 2a: an unpaid reservation expires and its units return (controlled clock)', () => {
  let t: TestApp;
  let scheduler: SchedulerService;

  beforeAll(async () => {
    t = await createTestApp();
    scheduler = t.app.get(SchedulerService);
  });

  afterAll(async () => {
    await t?.close();
  });

  it('sweeper: after TTL the hold is EXPIRED and available is back to where it started', async () => {
    const offerId = await createOffer(t, 5);
    const [alice] = await createPlayers(t, 1);
    const res = await reserve(t, alice!.cookie, offerId, 2).expect(201);
    expect(await stockOf(t, offerId)).toEqual({ stock: 5, available: 3, reserved: 2, sold: 0 });
    expect(new Date(res.body.expiresAt).getTime() - t.clock.now().getTime()).toBe(TTL);

    t.clock.advance(TTL - 1);
    expect((await scheduler.runOnce()).expired).toBe(0); // not yet: 1 ms before expiry
    expect(await stockOf(t, offerId)).toMatchObject({ available: 3, reserved: 2 });

    t.clock.advance(1_001);
    expect((await scheduler.runOnce()).expired).toBe(1);
    expect(await stockOf(t, offerId)).toEqual({ stock: 5, available: 5, reserved: 0, sold: 0 });
    const r = await t.prisma.reservation.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(r.status).toBe('EXPIRED');

    expect((await scheduler.runOnce()).expired).toBe(0); // second sweep: nothing left, no double release
    expect(await stockOf(t, offerId)).toEqual({ stock: 5, available: 5, reserved: 0, sold: 0 });
  });

  it('lazy: a sold-out offer frees expired holds inside the next reserve, without the sweeper', async () => {
    const offerId = await createOffer(t, 1);
    const [first, second] = await createPlayers(t, 2);
    await reserve(t, first!.cookie, offerId, 1).expect(201);
    await reserve(t, second!.cookie, offerId, 1).expect(409);

    t.clock.advance(TTL + 1_000);
    await reserve(t, second!.cookie, offerId, 1).expect(201); // the lazy release made room
    expect(await stockOf(t, offerId)).toEqual({ stock: 1, available: 0, reserved: 1, sold: 0 });
  });

  it('lazy on read: GET shows EXPIRED and returns the units', async () => {
    const offerId = await createOffer(t, 4);
    const [p] = await createPlayers(t, 1);
    const res = await reserve(t, p!.cookie, offerId, 3).expect(201);

    t.clock.advance(TTL + 1_000);
    const got = await request(t.app.getHttpServer())
      .get(`/api/v1/reservations/${res.body.id}`)
      .set('Cookie', p!.cookie)
      .expect(200);
    expect(got.body.status).toBe('EXPIRED');
    expect(await stockOf(t, offerId)).toEqual({ stock: 4, available: 4, reserved: 0, sold: 0 });
  });

  it('cannot be renewed: an expired hold stays expired; the player must reserve again with a new key', async () => {
    const offerId = await createOffer(t, 2);
    const [p] = await createPlayers(t, 1);
    const key = randomUUID();
    const first = await reserve(t, p!.cookie, offerId, 1, key).expect(201);

    t.clock.advance(TTL + 1_000);
    const replay = await reserve(t, p!.cookie, offerId, 1, key).expect(200); // same key → same, now expired, hold
    expect(replay.body).toMatchObject({ id: first.body.id, status: 'EXPIRED' });

    const fresh = await reserve(t, p!.cookie, offerId, 1).expect(201);
    expect(fresh.body.id).not.toBe(first.body.id);
  });
});
