import { IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class QuoteDto {
  /** "2 kg sugar, dish soap" */
  @IsString()
  @MinLength(1, { message: 'Say what to add.' })
  @MaxLength(300, { message: 'Keep it under 300 characters.' })
  text!: string;

  /** The user's own market prices (ingredient id → ₹/kg), as for a plan. */
  @IsOptional()
  @IsObject()
  prices?: Record<string, number>;
}

