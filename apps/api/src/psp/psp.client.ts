import { Inject, Injectable } from '@nestjs/common';
import type { Money } from '@dropvault/shared';
import { APP_CONFIG, type AppConfig } from '../config/config.js';

export interface CreatePaymentInput {
  orderId: string;
  amount: Money;
  returnUrl: string;
}

export interface CreatedPayment {
  paymentId: string;
  payUrl: string;
}

/** The api's view of the payment provider (docs/api/psp-openapi.yaml). Tests replace it with a fake. */
export abstract class PspClient {
  abstract createPayment(input: CreatePaymentInput): Promise<CreatedPayment>;
  /** Refund a payment. Must be safe to call twice. Throws if the PSP does not confirm. */
  abstract refund(paymentId: string): Promise<void>;
}

const TIMEOUT_MS = 5_000;

@Injectable()
export class HttpPspClient extends PspClient {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    super();
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatedPayment> {
    const res = await fetch(`${this.config.pspInternalUrl}/payments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status !== 201) throw new Error(`PSP createPayment failed: HTTP ${res.status}`);
    return (await res.json()) as CreatedPayment;
  }

  async refund(paymentId: string): Promise<void> {
    const res = await fetch(
      `${this.config.pspInternalUrl}/payments/${encodeURIComponent(paymentId)}/refund`,
      { method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (res.status !== 200) throw new Error(`PSP refund failed: HTTP ${res.status}`);
  }
}
