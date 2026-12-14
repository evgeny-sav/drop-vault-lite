import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import type { WebhookAck } from '@dropvault/shared';
import type { Request } from 'express';
import { ProblemException } from '../common/problem.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { PaymentWebhookDto } from './dto/payment-webhook.dto.js';
import { isValidSignature } from './signature.js';
import { WebhooksService } from './webhooks.service.js';

/** Called by the PSP only. No session: authenticated by the HMAC signature over the raw body. */
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly webhooks: WebhooksService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post('payments')
  @HttpCode(200)
  receive(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-psp-signature') signature: string | undefined,
    @Body() body: PaymentWebhookDto,
  ): Promise<WebhookAck> {
    if (!req.rawBody || !isValidSignature(this.config.pspWebhookSecret, req.rawBody, signature)) {
      throw new ProblemException(401, 'INVALID_SIGNATURE', 'Invalid webhook signature');
    }
    return this.webhooks.handle(body);
  }
}
