import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsNumber, IsString, Max, Min, ValidateNested } from 'class-validator';

export class PantryItemDto {
  @IsString()
  ingredient_id!: string;

  /** Grams. Zero means "none left" and is dropped before saving. */
  @IsNumber()
  @Min(0)
  @Max(20_000)
  qty_g!: number;
}

export class ReplacePantryDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => PantryItemDto)
  items!: PantryItemDto[];
}

export class ParsePantryDto {
  /** "paneer, 1 kg rice, dal" — free text from the voice/phrase box. */
  @IsString()
  text!: string;
}
