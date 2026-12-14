import { Injectable, Logger } from '@nestjs/common';
import type { OrderStatus, WebhookAck } from '@dropvault/shared';
import { Clock } from '../common/clock.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { ProblemException } from '../common/problem.js';
import { type DomainEvent, DomainEvents } from '../events/domain-events.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PspClient } from '../psp/psp.client.js';
import { StockService } from '../stock/stock.service.js';
import type { PaymentWebhookDto } from './dto/payment-webhook.dto.js';

const FINAL: OrderStatus[] = ['PAID', 'FAILED', 'REFUNDED'];
const TX_OPTIONS = { maxWait: 15_000, timeout: 15_000 } as const;

interface Outcome {
  result: WebhookAck['result'];
  orderStatus: OrderStatus;
  events: DomainEvent[];
  refund?: { orderId: string; paymentId: string; playerId: string };
}

/**
 * The ONLY way an order leaves PENDING (ADR-0005). Idempotent on eventId: the webhook_events insert and the state
 * change commit together, and a concurrent duplicate waits on the unique index, then sees DUPLICATE.
 */
@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly psp: PspClient,
    private readonly clock: Clock,
    private readonly events: DomainEvents,
  ) {}

  async handle(event: PaymentWebhookDto): Promise<WebhookAck> {
    const order = await this.prisma.order.findUnique({ where: { id: event.orderId } });
    if (!order) throw new ProblemException(404, 'ORDER_NOT_FOUND', 'Unknown order');
    if (order.providerPaymentId !== event.paymentId) {
      throw new ProblemException(400, 'VALIDATION_FAILED', 'Validation failed', undefined, [
        { field: 'paymentId', message: 'paymentId does not match the order' },
      ]);
    }

    let outcome: Outcome;
    try {
      outcome = await this.prisma.$transaction((tx) => this.apply(tx, event), TX_OPTIONS);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Seen this eventId before. Only a REFUND_PENDING order still has work to do: retry the refund.
      const current = await this.prisma.order.findUniqueOrThrow({ where: { id: event.orderId } });
      if (current.status === 'REFUND_PENDING') {
        return this.refund({
          orderId: current.id,
          paymentId: event.paymentId,
          playerId: current.playerId,
        });
      }
      return { result: 'DUPLICATE', orderStatus: current.status };
    }

    this.events.publish(outcome.events);
    if (outcome.refund) return this.refund(outcome.refund);
    return { result: outcome.result, orderStatus: outcome.orderStatus };
  }

  private async apply(tx: Prisma.TransactionClient, event: PaymentWebhookDto): Promise<Outcome> {
    const now = this.clock.now();
    // Throws P2002 for a known eventId: the whole transaction rolls back and handle() reports DUPLICATE.
    await tx.webhookEvent.create({
      data: {
        providerEventId: event.eventId,
        orderId: event.orderId,
        type: event.type,
        payload: JSON.parse(JSON.stringify(event)) as Prisma.InputJsonValue,
        receivedAt: now,
      },
    });
    const order = await tx.order.findUniqueOrThrow({ where: { id: event.orderId } });
    const refundOf = { orderId: order.id, paymentId: event.paymentId, playerId: order.playerId };

    if (FINAL.includes(order.status))
      return { result: 'IGNORED_FINAL', orderStatus: order.status, events: [] };
    if (order.status === 'REFUND_PENDING') {
      return { result: 'PROCESSED', orderStatus: order.status, events: [], refund: refundOf };
    }

    if (event.type === 'payment.failed') {
      const events = await this.stock.release(tx, order.reservationId, 'RELEASED', now, false);
      await this.setStatus(tx, order.id, 'FAILED', now);
      events.push(this.orderEvent(order.playerId, order.id, 'FAILED', now));
      return { result: 'PROCESSED', orderStatus: 'FAILED', events };
    }

    // payment.succeeded, on time: the hold becomes the sale.
    const converted = await this.stock.convert(tx, order.reservationId, now);
    if (converted.length > 0) {
      await this.setStatus(tx, order.id, 'PAID', now);
      return {
        result: 'PROCESSED',
        orderStatus: 'PAID',
        events: [...converted, this.orderEvent(order.playerId, order.id, 'PAID', now)],
      };
    }

    // payment.succeeded, late: release the expired hold if nobody has yet, then try to sell from current stock.
    const events = await this.stock.release(tx, order.reservationId, 'EXPIRED', now, true);
    if (await this.stock.sellLate(tx, order.offerId, order.quantity)) {
      await this.setStatus(tx, order.id, 'PAID', now);
      events.push(await this.stock.stockEvent(tx, order.offerId, now));
      events.push(this.orderEvent(order.playerId, order.id, 'PAID', now));
      return { result: 'PROCESSED', orderStatus: 'PAID', events };
    }
    // Units were resold: never oversell. Refund after commit.
    await this.setStatus(tx, order.id, 'REFUND_PENDING', now);
    events.push(this.orderEvent(order.playerId, order.id, 'REFUND_PENDING', now));
    return { result: 'PROCESSED', orderStatus: 'REFUND_PENDING', events, refund: refundOf };
  }

  /** Refund after commit. Failure → 502 so the PSP redelivers the webhook, and the redelivery retries this. */
  private async refund(r: {
    orderId: string;
    paymentId: string;
    playerId: string;
  }): Promise<WebhookAck> {
    try {
      await this.psp.refund(r.paymentId);
    } catch (error) {
      this.logger.warn(`Refund failed for order ${r.orderId}: ${String(error)}`);
      throw new ProblemException(
        502,
        'REFUND_FAILED',
        'Refund failed; redeliver the webhook to retry',
      );
    }
    const now = this.clock.now();
    const { count } = await this.prisma.order.updateMany({
      where: { id: r.orderId, status: 'REFUND_PENDING' },
      data: { status: 'REFUNDED' },
    });
    if (count === 1) this.events.publish([this.orderEvent(r.playerId, r.orderId, 'REFUNDED', now)]);
    return { result: 'PROCESSED', orderStatus: 'REFUNDED' };
  }

  /** Conditional on PENDING: a webhook can never move an order out of a final state. */
  private async setStatus(
    tx: Prisma.TransactionClient,
    orderId: string,
    status: OrderStatus,
    now: Date,
  ): Promise<void> {
    const { count } = await tx.order.updateMany({
      where: { id: orderId, status: 'PENDING' },
      data: { status, ...(status === 'PAID' && { paidAt: now }) },
    });
    if (count !== 1) throw new Error(`order ${orderId} was not PENDING`);
  }

  private orderEvent(
    playerId: string,
    orderId: string,
    status: OrderStatus,
    at: Date,
  ): DomainEvent {
    return { type: 'order.updated', playerId, orderId, status, at };
  }
}
