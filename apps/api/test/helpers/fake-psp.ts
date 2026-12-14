import { randomUUID } from 'node:crypto';
import {
  type CreatePaymentInput,
  type CreatedPayment,
  PspClient,
} from '../../src/psp/psp.client.js';

/** In-memory PSP for tests: records calls; createPayment / refund can be told to fail. */
export class FakePsp extends PspClient {
  readonly payments = new Map<string, CreatePaymentInput>();
  readonly refunds: string[] = [];
  failCreate = false;
  failRefund = false;

  async createPayment(input: CreatePaymentInput): Promise<CreatedPayment> {
    if (this.failCreate) throw new Error('PSP down (fake)');
    const paymentId = `pay_${randomUUID()}`;
    this.payments.set(paymentId, input);
    return { paymentId, payUrl: `http://psp.test/pay/${paymentId}` };
  }

  async refund(paymentId: string): Promise<void> {
    if (this.failRefund) throw new Error('refund failed (fake)');
    this.refunds.push(paymentId);
  }
}
