import { IsIn } from 'class-validator';
import type { BillingPeriod } from '../billing.types.js';

export class CheckoutDto {
  @IsIn(['monthly', 'yearly'], { message: 'Choose monthly or yearly.' })
  period!: BillingPeriod;
}
