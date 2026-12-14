import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { hashToken } from '../../src/auth/auth.service.js';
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
