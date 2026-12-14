import { Inject, Injectable } from '@nestjs/common';
import type { Reservation } from '@dropvault/shared';
import { Clock } from '../common/clock.js';
import { ProblemException } from '../common/problem.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { type DomainEvent, DomainEvents } from '../events/domain-events.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StockService } from '../stock/stock.service.js';

const MINUTE_MS = 60_000;
// 200 concurrent reserves queue for a pool of DB connections; give them time to get one (default maxWait is 2 s).
const TX_OPTIONS = { maxWait: 15_000, timeout: 15_000 } as const;

type ReservationRow = Prisma.ReservationGetPayload<{
  include: { order: { select: { id: true } } };
}>;

export interface ReserveResult {
  created: boolean;
  reservation: Reservation;
}

@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly clock: Clock,
    private readonly events: DomainEvents,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Reserve 1–3 units, all-or-nothing (ADR-0003, ADR-0010).
   * One transaction: lazy-expire holds on this offer → atomic conditional take → insert reservation.
   * Any failure rolls the whole thing back, including the stock change.
   */
  async reserve(
    playerId: string,
    offerId: string,
    quantity: number,
    idempotencyKey: string,
  ): Promise<ReserveResult> {
    const replay = await this.findReplay(playerId, offerId, quantity, idempotencyKey);
    if (replay) return replay;

    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + this.config.reservationTtlMinutes * MINUTE_MS);
    let events: DomainEvent[] = [];
    let id: string;
    try {
      id = await this.prisma.$transaction(async (tx) => {
        events = await this.stock.releaseExpiredForOffer(tx, offerId, now);
        if (!(await this.stock.take(tx, offerId, quantity, now))) {
          throw await this.whyNotTaken(tx, offerId, now);
        }
        const r = await tx.reservation.create({
          data: { offerId, playerId, quantity, idempotencyKey, expiresAt, createdAt: now },
        });
        events.push(await this.stock.stockEvent(tx, offerId, now));
        return r.id;
      }, TX_OPTIONS);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Rolled back. Either the same key won a race (replay), or the player already holds this offer.
      const raced = await this.findReplay(playerId, offerId, quantity, idempotencyKey);
      if (raced) return raced;
      throw new ProblemException(
        409,
        'ACTIVE_RESERVATION_EXISTS',
        'You already have an active reservation for this offer',
      );
    }
    this.events.publish(events);
    return { created: true, reservation: await this.get(playerId, id) };
  }

  /** One of the caller's reservations; another player's is 404. An expired ACTIVE hold is released on read (lazy). */
  async get(playerId: string, reservationId: string): Promise<Reservation> {
    const row = await this.findOwn(playerId, reservationId);
    const now = this.clock.now();
    if (row.status === 'ACTIVE' && row.expiresAt <= now) {
      const events = await this.prisma.$transaction(
        (tx) => this.stock.release(tx, row.id, 'EXPIRED', now, true),
        TX_OPTIONS,
      );
      this.events.publish(events);
      return this.toDto(await this.findOwn(playerId, reservationId), now);
    }
    return this.toDto(row, now);
  }

  /** Same key seen before: same body → the existing reservation (200); different body → 422. */
  private async findReplay(
    playerId: string,
    offerId: string,
    quantity: number,
    idempotencyKey: string,
  ): Promise<ReserveResult | null> {
    const existing = await this.prisma.reservation.findUnique({
      where: { playerId_idempotencyKey: { playerId, idempotencyKey } },
    });
    if (!existing) return null;
    if (existing.offerId !== offerId || existing.quantity !== quantity) {
      throw new ProblemException(
        422,
        'IDEMPOTENCY_KEY_REUSED',
        'Idempotency-Key was already used with a different request',
      );
    }
    return { created: false, reservation: await this.get(playerId, existing.id) };
  }

  /** The take matched 0 rows: pick the error. This read only chooses the message; it never changes stock. */
  private async whyNotTaken(
    tx: Prisma.TransactionClient,
    offerId: string,
    now: Date,
  ): Promise<ProblemException> {
    const offer = await tx.offer.findUnique({ where: { id: offerId } });
    if (!offer) return new ProblemException(404, 'NOT_FOUND', 'Offer not found');
    if (offer.opensAt > now) {
      return new ProblemException(
        409,
        'NOT_OPEN',
        'Drop not open yet',
        `Opens at ${offer.opensAt.toISOString()}`,
      );
    }
    return new ProblemException(
      409,
      'SOLD_OUT',
      'Sold out',
      offer.available === 0 ? 'No units left' : `Only ${offer.available} left`,
    );
  }

  private async findOwn(playerId: string, reservationId: string): Promise<ReservationRow> {
    const row = await this.prisma.reservation.findFirst({
      where: { id: reservationId, playerId },
      include: { order: { select: { id: true } } },
    });
    if (!row) throw new ProblemException(404, 'NOT_FOUND', 'Reservation not found');
    return row;
  }

  private toDto(r: ReservationRow, now: Date): Reservation {
    return {
      id: r.id,
      offerId: r.offerId,
      quantity: r.quantity,
      status: r.status,
      expiresAt: r.expiresAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
      orderId: r.order?.id ?? null,
      serverTime: now.toISOString(),
    };
  }
}
