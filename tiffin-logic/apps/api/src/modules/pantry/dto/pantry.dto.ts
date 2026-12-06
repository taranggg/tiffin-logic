import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsNumber, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class PantryItemDto {
  @IsString()
  @Matches(/^[a-z0-9_]{1,64}$/, { message: 'ingredient_id must be an ingredient id like "toor_dal"' })
  ingredient_id!: string;

  /** Grams. Zero means "none left" and is dropped before saving. */
  @IsNumber({ allowNaN: false, allowInfinity: false })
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
  @MaxLength(500, { message: 'Keep the list under 500 characters.' })
  text!: string;
}
