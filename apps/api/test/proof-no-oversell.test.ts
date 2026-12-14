import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOffer, createPlayers, reserve, stockOf } from './helpers/fixtures.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

/**
 * Required proof test 1 (brief section 3, SDD 8.1): no oversell.
 * 200 parallel reserve attempts from different players on an offer with 20 units give exactly 20 successful reservations.
 */
describe('PROOF 1: no oversell under 200 parallel reserves', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t?.close();
  });

  it('200 players race for 20 units: exactly 20 succeed, 180 get SOLD_OUT, counters stay consistent', async () => {
    const offerId = await createOffer(t, 20);
    const players = await createPlayers(t, 200, 'racer');

    const responses = await Promise.all(players.map((p) => reserve(t, p.cookie, offerId, 1)));

    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(20);
    expect(statuses.filter((s) => s === 409)).toHaveLength(180);
    for (const r of responses.filter((x) => x.status === 409)) {
      expect(r.body.code).toBe('SOLD_OUT');
    }

    expect(await stockOf(t, offerId)).toEqual({ stock: 20, available: 0, reserved: 20, sold: 0 });
    const active = await t.prisma.reservation.findMany({ where: { offerId, status: 'ACTIVE' } });
    expect(active).toHaveLength(20);
    expect(new Set(active.map((r) => r.playerId)).size).toBe(20); // 20 different winners
  });

  it('multi-unit holds are all-or-nothing under contention', async () => {
    const offerId = await createOffer(t, 10);
    const players = await createPlayers(t, 50, 'trio');

    const responses = await Promise.all(players.map((p) => reserve(t, p.cookie, offerId, 3)));

    // 10 units, 3 each: at most 3 holds fit (9 units). Nobody gets a partial hold.
    expect(responses.filter((r) => r.status === 201)).toHaveLength(3);
    expect(await stockOf(t, offerId)).toEqual({ stock: 10, available: 1, reserved: 9, sold: 0 });
    const held = await t.prisma.reservation.findMany({ where: { offerId } });
    expect(held.every((r) => r.quantity === 3)).toBe(true);
  });
});
