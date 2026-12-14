import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Res, UseGuards } from '@nestjs/common';
import type { Reservation } from '@dropvault/shared';
import type { Response } from 'express';
import type { AuthPlayer } from '../auth/auth.types.js';
import { CurrentPlayer, SessionGuard } from '../auth/session.guard.js';
import { IdempotencyKey } from '../common/idempotency-key.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { ReservationsService } from './reservations.service.js';

@Controller('reservations')
@UseGuards(SessionGuard)
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  /** 201 new reservation; 200 replay of a known Idempotency-Key. */
  @Post()
  async create(
    @CurrentPlayer() player: AuthPlayer,
    @IdempotencyKey() key: string,
    @Body() body: CreateReservationDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Reservation> {
    const result = await this.reservations.reserve(player.id, body.offerId, body.quantity, key);
    res.status(result.created ? 201 : 200);
    return result.reservation;
  }

  @Get(':reservationId')
  get(
    @CurrentPlayer() player: AuthPlayer,
    @Param('reservationId', ParseUUIDPipe) reservationId: string,
  ): Promise<Reservation> {
    return this.reservations.get(player.id, reservationId);
  }
}
