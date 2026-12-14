import { EventEmitter } from 'node:events';
import { Global, Injectable, Module } from '@nestjs/common';
import type { OrderStatus, ReservationStatus, StockLevels } from '@dropvault/shared';

/** Domain events, published only AFTER the DB transaction commits (ADR-0012). They are hints; REST stays the truth. */
export type DomainEvent =
  | { type: 'offer.stock'; offerId: string; stockLevels: StockLevels; at: Date }
  | { type: 'offer.opened'; offerId: string; opensAt: Date }
  | {
      type: 'reservation.updated';
      playerId: string;
      reservationId: string;
      offerId: string;
      status: ReservationStatus;
      at: Date;
    }
  | { type: 'order.updated'; playerId: string; orderId: string; status: OrderStatus; at: Date };

@Injectable()
export class DomainEvents {
  private readonly emitter = new EventEmitter();

  publish(events: DomainEvent[]): void {
    for (const event of events) this.emitter.emit('event', event);
  }

  subscribe(handler: (event: DomainEvent) => void): () => void {
    this.emitter.on('event', handler);
    return () => this.emitter.off('event', handler);
  }
}

@Global()
@Module({ providers: [DomainEvents], exports: [DomainEvents] })
export class EventsModule {}
