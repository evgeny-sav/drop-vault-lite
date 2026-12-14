import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { io, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { SchedulerService } from '../src/scheduler/scheduler.service.js';
import {
  createOffer,
  createPlayers,
  paymentEvent,
  reserve,
  reserveAndCheckout,
  sendWebhook,
  stockOf,
} from './helpers/fixtures.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

const WEB_ORIGIN = 'http://localhost:8080'; // the default allowed origin (WEB_PUBLIC_URL)
const MINUTE = 60_000;

interface Received {
  name: string;
  payload: Record<string, unknown>;
}

/** A connected socket that records every event it receives. */
interface Listener {
  socket: Socket;
  events: Received[];
  named: (name: string) => Received['payload'][];
}

let t: TestApp;
let url: string;
const open: Socket[] = [];

function connect(cookie?: string, origin = WEB_ORIGIN): Promise<Listener> {
  const socket = io(url, {
    path: '/socket.io',
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    extraHeaders: { origin, ...(cookie ? { cookie } : {}) },
  });
  open.push(socket);
  const events: Received[] = [];
  socket.onAny((name: string, payload: Record<string, unknown>) => events.push({ name, payload }));
  const listener = {
    socket,
    events,
    named: (name: string) => events.filter((e) => e.name === name).map((e) => e.payload),
  };
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(listener));
    socket.once('connect_error', reject);
  });
}

async function until(check: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`timed out waiting for ${what}`);
}

/** Give any wrongly routed event time to arrive before asserting it didn't. */
const settle = () => new Promise((r) => setTimeout(r, 150));

beforeAll(async () => {
  t = await createTestApp();
  url = `http://127.0.0.1:${(t.app.getHttpServer().address() as AddressInfo).port}`;
});

afterEach(() => {
  for (const s of open.splice(0)) s.disconnect();
});

afterAll(async () => {
  await t?.close();
});

describe('realtime: Socket.IO events (asyncapi.yaml, ADR-0012)', () => {
  it('everyone gets offer.stock after a reserve; the numbers match the committed DB row', async () => {
    const offerId = await createOffer(t, 10);
    const [alice] = await createPlayers(t, 1);
    const anon = await connect();

    await reserve(t, alice!.cookie, offerId, 3).expect(201);
    await until(() => anon.named('offer.stock').some((e) => e.offerId === offerId), 'offer.stock');

    const event = anon.named('offer.stock').find((e) => e.offerId === offerId)!;
    expect(event.stockLevels).toEqual(await stockOf(t, offerId));
    expect(event.stockLevels).toEqual({ stock: 10, available: 7, reserved: 3, sold: 0 });
    expect(typeof event.at).toBe('string');
  });

  it("private events reach only their owner: alice sees her order, bob and anonymous don't", async () => {
    const offerId = await createOffer(t, 5);
    const [alice, bob] = await createPlayers(t, 2);
    const aliceSocket = await connect(alice!.cookie);
    const bobSocket = await connect(bob!.cookie);
    const anon = await connect();

    const { reservationId, order, paymentId } = await reserveAndCheckout(
      t,
      alice!.cookie,
      offerId,
      2,
    );
    await sendWebhook(t, paymentEvent(order, paymentId, 'payment.succeeded')).expect(200);

    await until(() => aliceSocket.named('order.updated').length > 0, 'order.updated');
    expect(aliceSocket.named('order.updated')).toEqual([
      { orderId: order.id, status: 'PAID', at: expect.any(String) },
    ]);
    expect(aliceSocket.named('reservation.updated')).toEqual([
      { reservationId, offerId, status: 'CONVERTED', at: expect.any(String) },
    ]);

    await settle();
    for (const other of [bobSocket, anon]) {
      expect(other.named('order.updated')).toEqual([]);
      expect(other.named('reservation.updated')).toEqual([]);
    }
    // ...while the public stock change reached everyone.
    expect(bobSocket.named('offer.stock').some((e) => e.offerId === offerId)).toBe(true);
  });

  it('a duplicate webhook pushes no second order.updated', async () => {
    const offerId = await createOffer(t, 5);
    const [alice] = await createPlayers(t, 1);
    const socket = await connect(alice!.cookie);
    const { order, paymentId } = await reserveAndCheckout(t, alice!.cookie, offerId, 1);
    const event = paymentEvent(order, paymentId, 'payment.succeeded');
    await sendWebhook(t, event).expect(200);
    await sendWebhook(t, event).expect(200);
    await until(() => socket.named('order.updated').length > 0, 'order.updated');
    await settle();
    expect(socket.named('order.updated')).toHaveLength(1);
  });

  it('expiry (fake clock + sweeper): the owner gets EXPIRED, everyone gets the returned stock', async () => {
    const scheduler = t.app.get(SchedulerService);
    const offerId = await createOffer(t, 4);
    const [alice] = await createPlayers(t, 1);
    const res = await reserve(t, alice!.cookie, offerId, 2).expect(201);
    const owner = await connect(alice!.cookie);
    const anon = await connect();

    t.clock.advance(5 * MINUTE + 1_000);
    await scheduler.runOnce();

    await until(() => owner.named('reservation.updated').length > 0, 'reservation.updated');
    expect(owner.named('reservation.updated')).toEqual([
      { reservationId: res.body.id, offerId, status: 'EXPIRED', at: expect.any(String) },
    ]);
    await until(() => anon.named('offer.stock').some((e) => e.offerId === offerId), 'offer.stock');
    expect(anon.named('offer.stock').find((e) => e.offerId === offerId)!.stockLevels).toEqual({
      stock: 4,
      available: 4,
      reserved: 0,
      sold: 0,
    });
    expect(anon.named('reservation.updated')).toEqual([]);
  });

  it('a drop opening is broadcast as offer.opened', async () => {
    const scheduler = t.app.get(SchedulerService);
    await scheduler.runOnce(); // move the opener's window up to now
    const offerId = await createOffer(t, 3, 30_000);
    const anon = await connect();

    t.clock.advance(31_000);
    await scheduler.runOnce();

    await until(
      () => anon.named('offer.opened').some((e) => e.offerId === offerId),
      'offer.opened',
    );
    const offer = await t.prisma.offer.findUniqueOrThrow({ where: { id: offerId } });
    expect(anon.named('offer.opened').find((e) => e.offerId === offerId)).toEqual({
      offerId,
      opensAt: offer.opensAt.toISOString(),
    });
  });

  it('logout disconnects the sockets of that session', async () => {
    const [alice] = await createPlayers(t, 1);
    const socket = await connect(alice!.cookie);
    const disconnected = new Promise<string>((r) => socket.socket.once('disconnect', r));

    await request(t.app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', alice!.cookie)
      .expect(204);

    expect(await disconnected).toBe('io server disconnect');
  });

  it('a socket from another origin is refused', async () => {
    await expect(connect(undefined, 'https://evil.example')).rejects.toThrow();
  });

  it('a bad or missing cookie still connects, as an anonymous socket', async () => {
    const offerId = await createOffer(t, 5);
    const [alice] = await createPlayers(t, 1);
    const fake = await connect('dv_session=not-a-real-token');
    await reserve(t, alice!.cookie, offerId, 1).expect(201);
    await until(() => fake.named('offer.stock').some((e) => e.offerId === offerId), 'offer.stock');
    expect(fake.socket.connected).toBe(true);
  });

  // Last: moves the fake clock a day forward.
  it('a socket whose session has expired gets no private events and is disconnected', async () => {
    const offerId = await createOffer(t, 5);
    const [alice] = await createPlayers(t, 1); // sessions last 24 h
    const socket = await connect(alice!.cookie);
    const disconnected = new Promise<string>((r) => socket.socket.once('disconnect', r));

    // Make a private event for alice after her session has ended: her hold expires at the 25 h sweep.
    await reserve(t, alice!.cookie, offerId, 1).expect(201);
    t.clock.advance(25 * 60 * MINUTE);
    await t.app.get(SchedulerService).runOnce();

    expect(await disconnected).toBe('io server disconnect');
    expect(socket.named('reservation.updated')).toEqual([]);
  });
});
