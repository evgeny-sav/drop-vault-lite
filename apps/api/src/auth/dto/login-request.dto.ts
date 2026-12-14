import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

/** openapi.yaml #/components/schemas/LoginRequest */
export class LoginRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 50, example: 'alice' })
  @IsString()
  @Length(1, 50)
  username!: string;

  @ApiProperty({ minLength: 1, maxLength: 200, example: 'alice123' })
  @IsString()
  @Length(1, 200)
  password!: string;
}
