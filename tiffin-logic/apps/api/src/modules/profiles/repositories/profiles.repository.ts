import type { Appliance, Cuisine, Diet, Goal, MealSlot, Skill } from '@tiffin-logic/planner-engine';

export type SpiceLevel = 'mild' | 'medium' | 'hot';
export type Language = 'en' | 'hi';

/**
 * Everything a person tells us once at account setup, so each new plan starts
 * from it. One row per account (`user_id` is the key).
 */
export interface ProfileRecord {
  user_id: string;
  full_name: string | null;
  phone: string | null;
  city: string;
  region: string | null;
  language: Language;
  adults: number;
  children: number;
  /** Most permissive of `diets`; kept for older readers of the table. */
  diet: Diet;
  diets: Diet[];
  allergies: string[];
  dislikes: string[];
  appliances: Appliance[];
  cuisines: Cuisine[];
  spice_level: SpiceLevel;
  skill: Skill;
  goal: Goal;
  slots: MealSlot[];
  weekly_budget_inr: number | null;
  /** Null until account setup is finished. */
  onboarded_at: string | null;
  created_at: string;
  updated_at: string;
}

/** What a save writes: the record minus the server-owned fields. */
export type ProfileFields = Omit<ProfileRecord, 'user_id' | 'created_at' | 'updated_at'>;

export interface ProfilesRepository {
  get(userId: string): Promise<ProfileRecord | null>;
  /** Insert or replace the whole row; returns what is now stored. */
  upsert(userId: string, fields: ProfileFields): Promise<ProfileRecord>;
}

export const PROFILES_REPOSITORY = Symbol('PROFILES_REPOSITORY');
