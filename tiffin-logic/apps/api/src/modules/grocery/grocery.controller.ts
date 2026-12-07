import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { PLAN_BOUNDS } from '../plans/dto/plan-enums.js';
import { QuoteDto } from './dto/quote.dto.js';
import { quoteGroceryText } from './grocery-quote.js';

/** Same bounds as a plan's price_overrides; anything outside them is dropped. */
export function cleanPrices(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>).slice(0, PLAN_BOUNDS.maxPriceItems)) {
    if (
      /^[a-z0-9_]{1,64}$/.test(key) &&
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= 1 &&
      value <= PLAN_BOUNDS.maxPricePerKg
    ) {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Shopping-list extras. The list itself lives on the device (like ticks); this
 * only turns "2 kg sugar, dish soap" into lines priced by the engine. Public:
 * guests keep a shopping list too, and nothing is stored.
 */
@Controller('grocery')
export class GroceryController {
  @Post('quote')
  @HttpCode(200)
  quote(@Body() dto: QuoteDto) {
    return quoteGroceryText(dto.text, cleanPrices(dto.prices));
  }
}
