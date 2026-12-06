import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString, MaxLength } from 'class-validator';

/**
 * Claim guest plans (spec: guest mode, then "sign up and keep your plan").
 *
 * The ids are the capability: a guest plan is reachable by its id, so a person
 * who built a week before signing in can hand those ids over and keep it. The
 * server still refuses anything that already has an owner.
 */
export class ClaimPlansDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  plan_ids!: string[];
}
