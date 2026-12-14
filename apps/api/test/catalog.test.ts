import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Offer, OfferPage } from '@dropvault/shared';
import { createPlayers, reserve } from './helpers/fixtures.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

// The seed (prisma/seed.ts) is relative to the fake clock: 2 games x 20 offers, 7 live + 13 upcoming per game.
describe('catalog: GET /games, GET /offers, GET /offers/{id}', () => {
  let t: TestApp;
  const http = () => request(t.app.getHttpServer());
  const list = async (query: string): Promise<OfferPage> =>
    (await http().get(`/api/v1/offers${query}`).expect(200)).body as OfferPage;

  /** Walk every page and return all items in order. */
  async function listAll(query: string, limit: number): Promise<Offer[]> {
    const items: Offer[] = [];
    let cursor: string | null = null;
    do {
      const sep = query ? '&' : '?';
      const page: OfferPage = await list(
        `${query}${sep}limit=${limit}${cursor ? `&cursor=${cursor}` : ''}`,
      );
      expect(page.items.length).toBeLessThanOrEqual(limit);
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return items;
  }

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t?.close();
  });

  it('GET /games lists the two seeded games, sorted by name, without login', async () => {
    const res = await http().get('/api/v1/games').expect(200);
    expect(res.body.map((g: { name: string }) => g.name)).toEqual([
      'Iron Harbor',
      'Starfall Legends',
    ]);
  });

  it('GET /offers is public, sorted by (opensAt, id), with serverTime and the contract shape', async () => {
    const page = await list('');
    expect(page.items).toHaveLength(20); // default limit
    expect(page.nextCursor).not.toBeNull();
    expect(page.serverTime).toBe(t.clock.now().toISOString());
    const times = page.items.map((o) => o.opensAt);
    expect([...times].sort()).toEqual(times);
    expect(page.items[0]).toMatchObject({
      game: { id: expect.any(String), name: expect.any(String) },
      price: { amountCents: expect.any(Number), currency: 'USD' },
      stockLevels: {
        stock: expect.any(Number),
        available: expect.any(Number),
        reserved: 0,
        sold: 0,
      },
    });
  });

  it('cursor paging returns every offer exactly once, in order', async () => {
    const all = await listAll('', 7);
    expect(all).toHaveLength(40);
    expect(new Set(all.map((o) => o.id)).size).toBe(40);
    const keys = all.map((o) => `${o.opensAt}|${o.id}`);
    expect([...keys].sort()).toEqual(keys);
  });

  it('paging is stable when a new offer is inserted before the cursor', async () => {
    const first = await list('?limit=10');
    const game = await t.prisma.game.findFirstOrThrow();
    const early = await t.prisma.offer.create({
      data: {
        gameId: game.id,
        name: 'Inserted Early Bird',
        category: 'SKIN',
        priceCents: 100,
        currency: 'USD',
        opensAt: new Date(t.clock.now().getTime() - 30 * 24 * HOUR), // sorts before everything
        stock: 1,
        available: 1,
      },
    });
    const second = await list(`?limit=10&cursor=${first.nextCursor}`);
    const firstIds = new Set(first.items.map((o) => o.id));
    expect(second.items.some((o) => firstIds.has(o.id))).toBe(false); // no duplicates
    expect(second.items.some((o) => o.id === early.id)).toBe(false); // the insert doesn't shift pages
    await t.prisma.offer.delete({ where: { id: early.id } });
  });

  it('live=true returns only drops that are open now', async () => {
    const live = await listAll('?live=true', 100);
    expect(live).toHaveLength(14);
    expect(live.every((o) => new Date(o.opensAt) <= t.clock.now())).toBe(true);
    expect(live.every((o) => o.state !== 'UPCOMING')).toBe(true);
  });

  it('q searches by name, case-insensitively', async () => {
    const stardust = await listAll('?q=sTaRdUsT', 100);
    expect(stardust).toHaveLength(6);
    expect(stardust.every((o) => o.name.toLowerCase().includes('stardust'))).toBe(true);
    expect((await list('?q=no-such-offer')).items).toHaveLength(0);
  });

  it('filters by game and by one or more categories, combined with AND', async () => {
    const games = (await http().get('/api/v1/games')).body as { id: string; name: string }[];
    const harbor = games.find((g) => g.name === 'Iron Harbor')!;

    const byGame = await listAll(`?gameId=${harbor.id}`, 100);
    expect(byGame).toHaveLength(20);
    expect(byGame.every((o) => o.game.id === harbor.id)).toBe(true);

    const skins = await listAll('?category=SKIN', 100);
    expect(skins.every((o) => o.category === 'SKIN')).toBe(true);
    const skinsAndBundles = await listAll('?category=SKIN&category=BUNDLE', 100);
    expect(skinsAndBundles.length).toBeGreaterThan(skins.length);
    expect(skinsAndBundles.every((o) => o.category !== 'CURRENCY_PACK')).toBe(true);

    const combined = await listAll(`?gameId=${harbor.id}&category=SKIN&live=true`, 100);
    expect(combined.length).toBeGreaterThan(0);
    expect(
      combined.every(
        (o) => o.game.id === harbor.id && o.category === 'SKIN' && o.state !== 'UPCOMING',
      ),
    ).toBe(true);
  });

  it('filters by opening date range (inclusive)', async () => {
    const from = new Date(t.clock.now().getTime() + 1 * MINUTE).toISOString();
    const to = new Date(t.clock.now().getTime() + 10 * MINUTE).toISOString();
    const soon = await listAll(`?opensFrom=${from}&opensTo=${to}`, 100);
    // seed: drops at +2, +3, +5, +10 min in each game; +10 min is on the inclusive bound
    expect(soon).toHaveLength(8);
    expect(soon.every((o) => o.opensAt >= from && o.opensAt <= to)).toBe(true);
  });

  it('computes state from serverTime: UPCOMING, LIVE, SOLD_OUT', async () => {
    const live = await listAll('?live=true', 100);
    const target = live.find((o) => o.stockLevels.stock === 3)!; // a 3-unit live drop from the seed
    expect(target.state).toBe('LIVE');

    const players = await createPlayers(t, 1);
    await reserve(t, players[0]!.cookie, target.id, 3).expect(201);
    const after = (await http().get(`/api/v1/offers/${target.id}`).expect(200)).body;
    expect(after.state).toBe('SOLD_OUT');
    expect(after.stockLevels).toEqual({ stock: 3, available: 0, reserved: 3, sold: 0 });

    const upcoming = (
      await list('?opensFrom=' + new Date(t.clock.now().getTime() + 1).toISOString())
    ).items[0]!;
    expect(upcoming.state).toBe('UPCOMING');
  });

  it('GET /offers/{id}: the offer with serverTime; unknown 404; malformed 400', async () => {
    const some = (await list('?limit=1')).items[0]!;
    const res = await http().get(`/api/v1/offers/${some.id}`).expect(200);
    expect(res.body).toMatchObject({ id: some.id, serverTime: t.clock.now().toISOString() });
    await http().get('/api/v1/offers/00000000-0000-4000-8000-000000000000').expect(404);
    await http().get('/api/v1/offers/nope').expect(400);
  });

  it('rejects bad query parameters with 400', async () => {
    const cases: [string, string][] = [
      ['?limit=0', 'VALIDATION_FAILED'],
      ['?limit=101', 'VALIDATION_FAILED'],
      ['?category=HAT', 'VALIDATION_FAILED'],
      ['?gameId=nope', 'VALIDATION_FAILED'],
      ['?live=maybe', 'VALIDATION_FAILED'],
      ['?opensFrom=yesterday', 'VALIDATION_FAILED'],
      ['?opensFrom=2026-12-20T00:00:00Z&opensTo=2026-12-10T00:00:00Z', 'VALIDATION_FAILED'],
      ['?cursor=garbage', 'INVALID_CURSOR'],
      ['?unknown=1', 'VALIDATION_FAILED'],
    ];
    for (const [query, code] of cases) {
      const res = await http().get(`/api/v1/offers${query}`);
      expect({ query, status: res.status, code: res.body.code }).toEqual({
        query,
        status: 400,
        code,
      });
    }
  });
});
