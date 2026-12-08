import { BadRequestException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { INGREDIENT_MAP, type Diet, type MealSlot } from '@tiffin-logic/planner-engine';
import type { AuthUser } from '../auth/index.js';
import { DIETS, MEAL_SLOTS } from '../plans/index.js';
import type { SaveProfileDto } from './dto/profile.dto.js';
import {
  PROFILES_REPOSITORY,
  type ProfileFields,
  type ProfileRecord,
  type ProfilesRepository,
} from './repositories/index.js';

/** What the app receives: the stored row plus the account email and an `onboarded` flag. */
export interface ProfileView extends Omit<ProfileRecord, 'user_id'> {
  user_id: string;
  email: string | null;
  /** False until account setup has been finished once. */
  onboarded: boolean;
}

/** Most permissive first: the diet that speaks for a mixed table (mirrors the app). */
const DIET_ORDER: Diet[] = ['nonveg', 'egg', 'veg', 'jain', 'vegan'];

export function sortDiets(diets: Diet[]): Diet[] {
  return [...new Set(diets)].sort((a, b) => DIET_ORDER.indexOf(a) - DIET_ORDER.indexOf(b));
}

/** The answers a brand-new account starts from (also the planner's own defaults). */
export function defaultProfile(user: AuthUser): ProfileView {
  const now = new Date().toISOString();
  return {
    user_id: user.id,
    email: user.email,
    full_name: null,
    phone: null,
    city: 'Ranchi',
    region: null,
    language: 'en',
    adults: 1,
    children: 0,
    diet: 'veg',
    diets: ['veg'],
    allergies: [],
    dislikes: [],
    appliances: ['stove', 'pressure_cooker'],
    cuisines: [],
    spice_level: 'medium',
    skill: 'comfortable',
    goal: 'balanced',
    slots: ['breakfast', 'lunch', 'dinner'],
    weekly_budget_inr: 1000,
    onboarded_at: null,
    created_at: now,
    updated_at: now,
    onboarded: false,
  };
}

@Injectable()
export class ProfilesService {
  private readonly logger = new Logger(ProfilesService.name);

  constructor(@Inject(PROFILES_REPOSITORY) private readonly repo: ProfilesRepository) {}

  /** The saved profile, or the defaults with `onboarded: false` for an account that has none yet. */
  async get(user: AuthUser): Promise<ProfileView> {
    let row: ProfileRecord | null;
    try {
      row = await this.repo.get(user.id);
    } catch (error) {
      this.logger.error(`profile read failed for ${user.id}: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Could not read your profile right now. Please try again.');
    }
    return row ? this.view(row, user) : defaultProfile(user);
  }

  /** Saves the whole profile and marks account setup as done (the first save sets `onboarded_at`). */
  async save(user: AuthUser, dto: SaveProfileDto): Promise<ProfileView> {
    // The planner matches these against ingredient ids; an unknown id would silently filter nothing.
    for (const id of [...dto.allergies, ...dto.dislikes]) {
      if (!INGREDIENT_MAP[id]) throw new BadRequestException(`Unknown ingredient: ${id}`);
    }
    let existing: ProfileRecord | null = null;
    try {
      existing = await this.repo.get(user.id);
    } catch {
      /* a failed read only costs the original onboarded_at; the write below reports real trouble */
    }
    const diets = sortDiets(dto.diets);
    const fields: ProfileFields = {
      full_name: dto.full_name,
      phone: dto.phone ?? null,
      city: dto.city,
      region: dto.region ?? null,
      language: dto.language,
      adults: dto.adults,
      children: dto.children,
      diet: diets[0],
      diets,
      allergies: dto.allergies,
      dislikes: dto.dislikes,
      appliances: [...new Set(dto.appliances)],
      cuisines: [...new Set(dto.cuisines)],
      spice_level: dto.spice_level,
      skill: dto.skill,
      goal: dto.goal,
      // Stored in meal order, so every reader sees breakfast before dinner.
      slots: MEAL_SLOTS.filter((s: MealSlot) => dto.slots.includes(s)),
      weekly_budget_inr: dto.weekly_budget_inr ?? null,
      onboarded_at: existing?.onboarded_at ?? new Date().toISOString(),
    };
    try {
      return this.view(await this.repo.upsert(user.id, fields), user);
    } catch (error) {
      this.logger.error(`profile save failed for ${user.id}: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Could not save your profile right now. Please try again.');
    }
  }

  private view(row: ProfileRecord, user: AuthUser): ProfileView {
    // Rows written before account setup existed may carry a lone `diet`.
    const diets = row.diets?.length ? row.diets : DIETS.includes(row.diet) ? [row.diet] : (['veg'] as Diet[]);
    return {
      ...row,
      diets,
      allergies: row.allergies ?? [],
      dislikes: row.dislikes ?? [],
      cuisines: row.cuisines ?? [],
      email: user.email,
      onboarded: !!row.onboarded_at,
    };
  }
}
