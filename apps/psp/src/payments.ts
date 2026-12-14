import { randomUUID } from 'node:crypto';
import type { Money } from '@dropvault/shared';

export type PaymentStatus = 'CREATED' | 'SUCCEEDED' | 'FAILED';

export interface Payment {
  id: string;
  orderId: string;
  amount: Money;
  returnUrl: string;
  status: PaymentStatus;
  refunded: boolean;
  createdAt: Date;
}

/** In-memory payments. A restart forgets them, which is fine for a mock (ADR-0007). */
export class PaymentStore {
  private readonly byId = new Map<string, Payment>();

  create(input: { orderId: string; amount: Money; returnUrl: string }): Payment {
    const payment: Payment = {
      id: `pay_${randomUUID()}`,
      ...input,
      status: 'CREATED',
      refunded: false,
      createdAt: new Date(),
    };
    this.byId.set(payment.id, payment);
    return payment;
  }

  get(id: string): Payment | undefined {
    return this.byId.get(id);
  }
}
