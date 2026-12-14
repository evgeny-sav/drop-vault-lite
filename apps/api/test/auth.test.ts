import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashToken } from '../src/auth/auth.service.js';
import { createTestApp, type TestApp } from './helpers/test-app.js';

const HOUR = 3_600_000;

function sessionCookie(res: request.Response): string {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = header?.find((c) => c.startsWith('dv_session='));
  if (!cookie) throw new Error('no dv_session cookie set');
  return cookie;
}

function cookieValue(setCookie: string): string {
  return setCookie.split(';')[0]!.slice('dv_session='.length);
}

async function login(t: TestApp, username: string, password: string): Promise<string> {
  const res = await request(t.app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ username, password })
    .expect(200);
  return sessionCookie(res).split(';')[0]!;
}

describe('auth: login, session, logout', () => {
  let t: TestApp;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t?.close();
  });

  it('logs in a seeded player and sets an httpOnly, SameSite=Lax session cookie', async () => {
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ username: 'alice', password: 'alice123' })
      .expect(200);

    expect(res.body).toMatchObject({ username: 'alice', displayName: 'Alice' });
    expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
    const cookie = sessionCookie(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);
  });

  it('stores only the hash of the session token, never the token itself', async () => {
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ username: 'bob', password: 'bob123' })
      .expect(200);
    const token = cookieValue(sessionCookie(res));

    expect(await t.prisma.session.findUnique({ where: { id: token } })).toBeNull();
    expect(await t.prisma.session.findUnique({ where: { id: hashToken(token) } })).not.toBeNull();
  });

  it('gives the same 401 for a wrong password and an unknown user', async () => {
    const wrongPassword = await http()
      .post('/api/v1/auth/login')
      .send({ username: 'alice', password: 'nope' })
      .expect(401);
    const unknownUser = await http()
      .post('/api/v1/auth/login')
      .send({ username: 'mallory', password: 'nope' })
      .expect(401);

    expect(wrongPassword.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(wrongPassword.body).toEqual(unknownUser.body);
    expect(wrongPassword.body).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(wrongPassword.headers['set-cookie']).toBeUndefined();
  });

  it('rejects an invalid body with 400 VALIDATION_FAILED and per-field errors', async () => {
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ username: 'alice', isAdmin: true })
      .expect(400);

    expect(res.body.code).toBe('VALIDATION_FAILED');
    const fields = (res.body.errors as { field: string }[]).map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(['password', 'isAdmin']));
  });

  it('GET /me returns the player for a valid cookie and 401 without one', async () => {
    const cookie = await login(t, 'bob', 'bob123');

    const me = await http().get('/api/v1/me').set('Cookie', cookie).expect(200);
    expect(me.body).toMatchObject({ username: 'bob', displayName: 'Bob' });

    const anonymous = await http().get('/api/v1/me').expect(401);
    expect(anonymous.body).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });

    await http().get('/api/v1/me').set('Cookie', 'dv_session=forged-token').expect(401);
  });

  it('each cookie resolves to its own player', async () => {
    const alice = await login(t, 'alice', 'alice123');
    const bob = await login(t, 'bob', 'bob123');

    expect((await http().get('/api/v1/me').set('Cookie', alice)).body.username).toBe('alice');
    expect((await http().get('/api/v1/me').set('Cookie', bob)).body.username).toBe('bob');
  });

  it('rejects a session once it has expired (controlled clock, no waiting)', async () => {
    const cookie = await login(t, 'alice', 'alice123');
    await http().get('/api/v1/me').set('Cookie', cookie).expect(200);

    t.clock.advance(24 * HOUR + 1); // SESSION_TTL_HOURS default 24
    await http().get('/api/v1/me').set('Cookie', cookie).expect(401);
  });

  it('logout deletes the session, so the old cookie stops working', async () => {
    const cookie = await login(t, 'alice', 'alice123');

    const res = await http().post('/api/v1/auth/logout').set('Cookie', cookie).expect(204);
    expect(sessionCookie(res)).toMatch(/dv_session=;/);

    await http().get('/api/v1/me').set('Cookie', cookie).expect(401);
    await http().post('/api/v1/auth/logout').expect(401);
  });
});
