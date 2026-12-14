import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { Clock } from '../common/clock.js';
import { ProblemException } from '../common/problem.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthPlayer } from './auth.types.js';

const HOUR_MS = 3_600_000;
// Compared against when the username doesn't exist, so a wrong username takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('dropvault-timing-equalizer', 10);

/** Sessions are stored by the SHA-256 of the cookie token; the raw token is only ever in the cookie (ADR-0006). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async verifyCredentials(username: string, password: string): Promise<AuthPlayer> {
    const player = await this.prisma.player.findUnique({ where: { username } });
    const ok = await bcrypt.compare(password, player?.passwordHash ?? DUMMY_HASH);
    if (!player || !ok) {
      // Same answer for unknown user and wrong password: don't reveal which usernames exist.
      throw new ProblemException(401, 'INVALID_CREDENTIALS', 'Invalid username or password');
    }
    return { id: player.id, username: player.username, displayName: player.displayName };
  }

  async createSession(playerId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(this.clock.now().getTime() + this.config.sessionTtlHours * HOUR_MS);
    await this.prisma.session.create({ data: { id: hashToken(token), playerId, expiresAt } });
    return { token, expiresAt };
  }

  /** The session's player, or null if the token is unknown or the session has expired. */
  async resolveSession(token: string | undefined): Promise<AuthPlayer | null> {
    if (!token) return null;
    const session = await this.prisma.session.findUnique({
      where: { id: hashToken(token) },
      include: { player: true },
    });
    if (!session) return null;
    if (session.expiresAt <= this.clock.now()) {
      await this.prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }
    const { player } = session;
    return { id: player.id, username: player.username, displayName: player.displayName };
  }

  async deleteSession(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.prisma.session.deleteMany({ where: { id: hashToken(token) } });
  }
}
