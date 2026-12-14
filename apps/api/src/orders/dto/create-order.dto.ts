import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

/** openapi.yaml #/components/schemas/CreateOrderRequest */
export class CreateOrderDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  reservationId!: string;
}
