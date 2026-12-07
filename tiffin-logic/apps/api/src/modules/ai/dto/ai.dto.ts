import { Type } from 'class-transformer';
import { IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

/** Longest chat message we send on to a model: plenty for a request, bounded for cost. */
export const MAX_AI_MESSAGE_CHARS = 500;
/** ~1.5 MB of base64 ≈ a 1.1 MB photo — fits under the JSON body limit. */
export const MAX_IMAGE_BASE64_CHARS = 1_500_000;

/** Device-side facts sent with a chat turn. */
export class ChatContextDto {
  /** Which plan day "today" is on the phone's calendar. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  today_day?: number;

  /** The user's own market prices (ingredient id → ₹/kg); filtered to valid entries server-side. */
  @IsOptional()
  @IsObject()
  prices?: Record<string, number>;
}

export class ChatDto {
  /** Optional: with no plan, the assistant can still start one or work on the pantry and lists. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  plan_id?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ChatContextDto)
  context?: ChatContextDto;

  @IsString()
  @MinLength(1, { message: 'Say what you would like changed.' })
  @MaxLength(MAX_AI_MESSAGE_CHARS, { message: `Keep it under ${MAX_AI_MESSAGE_CHARS} characters.` })
  message!: string;
}

export class FridgeDto {
  @IsString()
  @MaxLength(64)
  plan_id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_AI_MESSAGE_CHARS, { message: `Keep the list under ${MAX_AI_MESSAGE_CHARS} characters.` })
  text?: string;

  /** Accepted so the app can send one; a vision model is required to read it. */
  @IsOptional()
  @IsString()
  @MaxLength(MAX_IMAGE_BASE64_CHARS, { message: 'That photo is too large.' })
  image_base64?: string;
}
