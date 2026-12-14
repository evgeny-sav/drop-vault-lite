import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsInt,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

class MoneyDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  amountCents!: number;

  @ApiProperty({ example: 'USD' })
  @Matches(/^[A-Z]{3}$/)
  currency!: string;
}

/** openapi.yaml #/components/schemas/PaymentWebhook */
export class PaymentWebhookDto {
  @ApiProperty()
  @IsString()
  @Length(1, 200)
  eventId!: string;

  @ApiProperty({ enum: ['payment.succeeded', 'payment.failed'] })
  @IsIn(['payment.succeeded', 'payment.failed'])
  type!: 'payment.succeeded' | 'payment.failed';

  @ApiProperty()
  @IsString()
  @Length(1, 200)
  paymentId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  orderId!: string;

  @ApiProperty({ type: MoneyDto })
  @ValidateNested()
  @Type(() => MoneyDto)
  amount!: MoneyDto;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601({ strict: true })
  occurredAt!: string;
}
