import { Injectable } from '@nestjs/common';
import type { StockLevels } from '@dropvault/shared';
import type { Prisma } from '../generated/prisma/client.js';
import type { DomainEvent } from '../events/domain-events.js';

type Tx = Prisma.TransactionClient;
type ClosingStatus = 'EXPIRED' | 'RELEASED';

/**
 * The ONLY code that changes the offers stock counters (ADR-0003). Every move is one conditional updateMany,
 * run inside the caller's transaction. Invariant: available + reserved + sold = stock, all >= 0 (DB CHECK backstop).
 * Lock order everywhere: reservation row first, then the offer row (SDD 5.1), so concurrent paths can't deadlock.
 */
@Injectable()
export class StockService {
  /** Reserve: available -= qty, reserved += qty, only if the drop is open and enough units are available. */
  async take(tx: Tx, offerId: string, qty: number, now: Date): Promise<boolean> {
    const { count } = await tx.offer.updateMany({
      where: { id: offerId, opensAt: { lte: now }, available: { gte: qty } },
      data: { available: { decrement: qty }, reserved: { increment: qty } },
    });
    return count === 1;
  }

  /**
   * Close one ACTIVE reservation as EXPIRED or RELEASED and give its units back.
   * Conditional on status = ACTIVE, so of the sweeper, the lazy path and the webhook exactly one wins.
   * `onlyIfExpired` makes it a no-op for a reservation that hasn't reached expires_at (sweeper / lazy expiry).
   */
  async release(
    tx: Tx,
    reservationId: string,
    status: ClosingStatus,
    now: Date,
    onlyIfExpired: boolean,
  ): Promise<DomainEvent[]> {
    const closed = await tx.reservation.updateMany({
      where: {
        id: reservationId,
        status: 'ACTIVE',
        ...(onlyIfExpired && { expiresAt: { lte: now } }),
      },
      data: { status, closedAt: now },
    });
    if (closed.count === 0) return []; // someone else closed it first, or not expired yet
    const r = await tx.reservation.findUniqueOrThrow({ where: { id: reservationId } });
    await tx.offer.update({
      where: { id: r.offerId },
      data: { reserved: { decrement: r.quantity }, available: { increment: r.quantity } },
    });
    return [
      {
        type: 'reservation.updated',
        playerId: r.playerId,
        reservationId: r.id,
        offerId: r.offerId,
        status,
        at: now,
      },
      await this.stockEvent(tx, r.offerId, now),
    ];
  }

  /**
   * Paid in time: ACTIVE (and not yet expired) → CONVERTED, reserved -= qty, sold += qty.
   * Returns [] if the reservation is no longer ACTIVE or has passed expires_at (then the late path applies).
   */
  async convert(tx: Tx, reservationId: string, now: Date): Promise<DomainEvent[]> {
    const done = await tx.reservation.updateMany({
      where: { id: reservationId, status: 'ACTIVE', expiresAt: { gt: now } },
      data: { status: 'CONVERTED', closedAt: now },
    });
    if (done.count === 0) return [];
    const r = await tx.reservation.findUniqueOrThrow({ where: { id: reservationId } });
    await tx.offer.update({
      where: { id: r.offerId },
      data: { reserved: { decrement: r.quantity }, sold: { increment: r.quantity } },
    });
    return [
      {
        type: 'reservation.updated',
        playerId: r.playerId,
        reservationId: r.id,
        offerId: r.offerId,
        status: 'CONVERTED',
        at: now,
      },
      await this.stockEvent(tx, r.offerId, now),
    ];
  }

  /**
   * Late payment (ADR-0005): the hold expired, so try to sell from what is available now.
   * available -= qty, sold += qty only if available >= qty. No opens_at check: the drop was open at reserve time.
   */
  async sellLate(tx: Tx, offerId: string, qty: number): Promise<boolean> {
    const { count } = await tx.offer.updateMany({
      where: { id: offerId, available: { gte: qty } },
      data: { available: { decrement: qty }, sold: { increment: qty } },
    });
    return count === 1;
  }

  /** Lazy expiry: close every expired ACTIVE hold on one offer, inside the caller's transaction (ADR-0004). */
  async releaseExpiredForOffer(tx: Tx, offerId: string, now: Date): Promise<DomainEvent[]> {
    const expired = await tx.reservation.findMany({
      where: { offerId, status: 'ACTIVE', expiresAt: { lte: now } },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    const events: DomainEvent[] = [];
    for (const { id } of expired)
      events.push(...(await this.release(tx, id, 'EXPIRED', now, true)));
    return events;
  }

  async stockEvent(tx: Tx, offerId: string, at: Date): Promise<DomainEvent> {
    const o = await tx.offer.findUniqueOrThrow({
      where: { id: offerId },
      select: { stock: true, available: true, reserved: true, sold: true },
    });
    const stockLevels: StockLevels = o;
    return { type: 'offer.stock', offerId, stockLevels, at };
  }
}
