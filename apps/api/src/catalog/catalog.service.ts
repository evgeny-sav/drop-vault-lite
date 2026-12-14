import { Injectable } from '@nestjs/common';
import type { Game, Offer, OfferPage, OfferWithServerTime } from '@dropvault/shared';
import { Clock } from '../common/clock.js';
import { ProblemException } from '../common/problem.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { decodeCursor, encodeCursor } from './cursor.js';
import type { ListOffersQueryDto } from './dto/list-offers-query.dto.js';

const DEFAULT_LIMIT = 20;
const WITH_GAME = { game: { select: { id: true, name: true } } } as const;
type OfferRow = Prisma.OfferGetPayload<{ include: typeof WITH_GAME }>;

/**
 * Public, read-only catalog. Stock shown is the committed counters; a hold that expired but hasn't been swept yet
 * may still count as reserved for up to one sweep interval (ADR-0004). Reads never change stock.
 */
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  listGames(): Promise<Game[]> {
    return this.prisma.game.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async listOffers(query: ListOffersQueryDto): Promise<OfferPage> {
    const now = this.clock.now();
    const limit = query.limit ?? DEFAULT_LIMIT;
    const opensFrom = query.opensFrom ? new Date(query.opensFrom) : undefined;
    const opensTo = query.opensTo ? new Date(query.opensTo) : undefined;
    if (opensFrom && opensTo && opensFrom > opensTo) {
      throw new ProblemException(400, 'VALIDATION_FAILED', 'Validation failed', undefined, [
        { field: 'opensFrom', message: 'opensFrom must not be after opensTo' },
      ]);
    }

    const and: Prisma.OfferWhereInput[] = [];
    if (query.q?.trim()) and.push({ name: { contains: query.q.trim(), mode: 'insensitive' } });
    if (query.gameId) and.push({ gameId: query.gameId });
    if (query.category?.length) and.push({ category: { in: query.category } });
    if (opensFrom) and.push({ opensAt: { gte: opensFrom } });
    if (opensTo) and.push({ opensAt: { lte: opensTo } });
    if (query.live) and.push({ opensAt: { lte: now } });
    if (query.cursor) {
      const c = decodeCursor(query.cursor);
      // Keyset paging: strictly after (opensAt, id). Stable while offers are added or stock changes.
      and.push({ OR: [{ opensAt: { gt: c.opensAt } }, { opensAt: c.opensAt, id: { gt: c.id } }] });
    }

    const rows = await this.prisma.offer.findMany({
      where: { AND: and },
      include: WITH_GAME,
      orderBy: [{ opensAt: 'asc' }, { id: 'asc' }],
      take: limit + 1, // one extra row tells us whether there is a next page
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map((r) => this.toDto(r, now)),
      nextCursor:
        rows.length > limit && last ? encodeCursor({ opensAt: last.opensAt, id: last.id }) : null,
      serverTime: now.toISOString(),
    };
  }

  async getOffer(offerId: string): Promise<OfferWithServerTime> {
    const now = this.clock.now();
    const row = await this.prisma.offer.findUnique({ where: { id: offerId }, include: WITH_GAME });
    if (!row) throw new ProblemException(404, 'NOT_FOUND', 'Offer not found');
    return { ...this.toDto(row, now), serverTime: now.toISOString() };
  }

  private toDto(r: OfferRow, now: Date): Offer {
    const state = r.opensAt > now ? 'UPCOMING' : r.available === 0 ? 'SOLD_OUT' : 'LIVE';
    return {
      id: r.id,
      game: r.game,
      name: r.name,
      category: r.category,
      price: { amountCents: r.priceCents, currency: r.currency },
      opensAt: r.opensAt.toISOString(),
      state,
      stockLevels: { stock: r.stock, available: r.available, reserved: r.reserved, sold: r.sold },
    };
  }
}
