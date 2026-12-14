import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Checkout, Order, PurchasePage } from '@dropvault/shared';
import { decodeCursor, encodeCursor } from '../catalog/cursor.js';
import { Clock } from '../common/clock.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { ProblemException } from '../common/problem.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { DomainEvents } from '../events/domain-events.js';
import type { Order as OrderRow, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PspClient } from '../psp/psp.client.js';
import { StockService } from '../stock/stock.service.js';
import { toOrderDto } from './orders.mapper.js';

const DEFAULT_LIMIT = 20;

export interface CheckoutResult {
  created: boolean;
  checkout: Checkout;
}

/**
 * Checkout creates ONE PENDING order per reservation and a payment at the PSP. Nothing here confirms a purchase:
 * only the webhook moves an order out of PENDING (ADR-0005, CLAUDE.md invariant 5).
 */
@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly psp: PspClient,
    private readonly clock: Clock,
    private readonly events: DomainEvents,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async checkout(
    playerId: string,
    reservationId: string,
    idempotencyKey: string,
  ): Promise<CheckoutResult> {
    const replay = await this.findReplay(playerId, reservationId, idempotencyKey);
    if (replay) return replay;

    const now = this.clock.now();
    const reservation = await this.prisma.reservation.findFirst({
      where: { id: reservationId, playerId },
      include: { offer: true, order: true },
    });
    if (!reservation) throw new ProblemException(404, 'NOT_FOUND', 'Reservation not found');
    if (reservation.order) {
      throw new ProblemException(
        409,
        'ALREADY_CHECKED_OUT',
        'This reservation is already checked out',
      );
    }
    if (reservation.status !== 'ACTIVE' || reservation.expiresAt <= now) {
      if (reservation.status === 'ACTIVE') {
        // Expired but not swept yet: release it now (lazy), then refuse.
        const events = await this.prisma.$transaction((tx) =>
          this.stock.release(tx, reservation.id, 'EXPIRED', now, true),
        );
        this.events.publish(events);
      }
      throw new ProblemException(409, 'RESERVATION_NOT_ACTIVE', 'Reservation is no longer active');
    }

    let order: OrderRow;
    try {
      order = await this.prisma.order.create({
        data: {
          reservationId,
          playerId,
          offerId: reservation.offerId,
          quantity: reservation.quantity,
          amountCents: reservation.offer.priceCents * reservation.quantity,
          currency: reservation.offer.currency,
          idempotencyKey,
          createdAt: now,
        },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const raced = await this.findReplay(playerId, reservationId, idempotencyKey);
      if (raced) return raced;
      throw new ProblemException(
        409,
        'ALREADY_CHECKED_OUT',
        'This reservation is already checked out',
      );
    }

    // The PSP call happens OUTSIDE any DB transaction (SDD 5.2). On failure, undo the order; the hold stays ACTIVE.
    try {
      const payment = await this.psp.createPayment({
        orderId: order.id,
        amount: { amountCents: order.amountCents, currency: order.currency },
        returnUrl: `${this.config.webPublicUrl}/orders/${order.id}`,
      });
      order = await this.prisma.order.update({
        where: { id: order.id },
        data: { providerPaymentId: payment.paymentId, payUrl: payment.payUrl },
      });
    } catch (error) {
      this.logger.warn(`PSP createPayment failed for order ${order.id}: ${String(error)}`);
      await this.prisma.order.deleteMany({ where: { id: order.id, status: 'PENDING' } });
      throw new ProblemException(
        502,
        'PAYMENT_PROVIDER_UNAVAILABLE',
        'Payment provider unavailable, please retry',
      );
    }
    return { created: true, checkout: { order: toOrderDto(order), payUrl: order.payUrl! } };
  }

  async getOrder(playerId: string, orderId: string): Promise<Order> {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, playerId } });
    if (!order) throw new ProblemException(404, 'NOT_FOUND', 'Order not found');
    return toOrderDto(order);
  }

  /** My purchases: always filtered by the session's player (invariant 7). Newest first, keyset cursor. */
  async listPurchases(
    playerId: string,
    limit = DEFAULT_LIMIT,
    cursor?: string,
  ): Promise<PurchasePage> {
    const and: Prisma.OrderWhereInput[] = [{ playerId }];
    if (cursor) {
      const c = decodeCursor(cursor); // same opaque (time, id) format as offers
      and.push({ OR: [{ createdAt: { lt: c.at } }, { createdAt: c.at, id: { lt: c.id } }] });
    }
    const rows = await this.prisma.order.findMany({
      where: { AND: and },
      include: { offer: { include: { game: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map((o) => ({
        orderId: o.id,
        offer: { id: o.offer.id, name: o.offer.name, gameName: o.offer.game.name },
        quantity: o.quantity,
        total: { amountCents: o.amountCents, currency: o.currency },
        status: o.status,
        createdAt: o.createdAt.toISOString(),
        paidAt: o.paidAt?.toISOString() ?? null,
      })),
      nextCursor:
        rows.length > limit && last ? encodeCursor({ at: last.createdAt, id: last.id }) : null,
    };
  }

  private async findReplay(
    playerId: string,
    reservationId: string,
    idempotencyKey: string,
  ): Promise<CheckoutResult | null> {
    const existing = await this.prisma.order.findUnique({
      where: { playerId_idempotencyKey: { playerId, idempotencyKey } },
    });
    if (!existing) return null;
    if (existing.reservationId !== reservationId) {
      throw new ProblemException(
        422,
        'IDEMPOTENCY_KEY_REUSED',
        'Idempotency-Key was already used with a different request',
      );
    }
    if (!existing.payUrl) {
      // The first request is still talking to the PSP.
      throw new ProblemException(409, 'ALREADY_CHECKED_OUT', 'Checkout in progress, retry shortly');
    }
    return { created: false, checkout: { order: toOrderDto(existing), payUrl: existing.payUrl } };
  }
}
