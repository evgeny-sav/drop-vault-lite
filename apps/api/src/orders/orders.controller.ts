import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Checkout, Order, PurchasePage } from '@dropvault/shared';
import type { Response } from 'express';
import type { AuthPlayer } from '../auth/auth.types.js';
import { CurrentPlayer, SessionGuard } from '../auth/session.guard.js';
import { IdempotencyKey } from '../common/idempotency-key.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { ListPurchasesQueryDto } from './dto/list-purchases-query.dto.js';
import { OrdersService } from './orders.service.js';

@Controller()
@UseGuards(SessionGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Checkout: 201 new order + payUrl; 200 replay of a known Idempotency-Key. */
  @Post('orders')
  async create(
    @CurrentPlayer() player: AuthPlayer,
    @IdempotencyKey() key: string,
    @Body() body: CreateOrderDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Checkout> {
    const result = await this.orders.checkout(player.id, body.reservationId, key);
    res.status(result.created ? 201 : 200);
    return result.checkout;
  }

  @Get('orders/:orderId')
  get(
    @CurrentPlayer() player: AuthPlayer,
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ): Promise<Order> {
    return this.orders.getOrder(player.id, orderId);
  }

  @Get('me/purchases')
  purchases(
    @CurrentPlayer() player: AuthPlayer,
    @Query() query: ListPurchasesQueryDto,
  ): Promise<PurchasePage> {
    return this.orders.listPurchases(player.id, query.limit, query.cursor);
  }
}
