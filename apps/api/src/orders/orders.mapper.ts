import type { Order } from '@dropvault/shared';
import type { Order as OrderRow } from '../generated/prisma/client.js';

export function toOrderDto(o: OrderRow): Order {
  return {
    id: o.id,
    reservationId: o.reservationId,
    offerId: o.offerId,
    quantity: o.quantity,
    total: { amountCents: o.amountCents, currency: o.currency },
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt?.toISOString() ?? null,
  };
}
