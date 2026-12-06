/**
 * What Tiffin Buddy reminds you about, and when: each morning at 8 the day's
 * menu, and at 8 in the evening anything to soak or prep for tomorrow.
 * Pure — unit-tested in tests/reminders.test.ts; src/reminders.ts schedules them.
 */
import type { Plan } from '../api';
import type { Lang } from '../services';
import { translate } from './copy';
import { prepFor, todaysMeals } from './progress';

export interface Reminder {
  at: Date;
  title: string;
  body: string;
}

export const MORNING_HOUR = 8;
export const EVENING_HOUR = 20;

const TEXT = {
  en: {
    morning: 'Today on your plate',
    evening: 'A small job for tonight',
    menu: (names: string[]) => `${names.join(', then ')}. Tap to see the recipes.`,
    prep: (tips: string[]) => `${tips.join(' ')} Tomorrow will thank you.`,
  },
  hi: {
    morning: 'आज की थाली',
    evening: 'आज रात का एक छोटा काम',
    menu: (names: string[]) => `${names.join(', फिर ')}। रेसिपी देखने के लिए छूइए।`,
    prep: (tips: string[]) => `${tips.join(' ')} कल आसान हो जाएगा।`,
  },
};

export function buildReminders(plan: Pick<Plan, 'created_at' | 'input' | 'meals' | 'prep_tips'>, now: Date, lang: Lang = 'en'): Reminder[] {
  const start = new Date(plan.created_at);
  if (Number.isNaN(start.getTime())) return [];
  const text = TEXT[lang];
  const out: Reminder[] = [];
  const total = Math.max(1, plan.input.duration_days);
  for (let day = 1; day <= total; day++) {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + day - 1);

    const { meals } = todaysMeals(plan.meals, day, {});
    if (meals.length) {
      const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), MORNING_HOUR);
      out.push({ at, title: `${translate(lang, 'buddy.name')}: ${text.morning}`, body: text.menu(meals.map((m) => m.recipe_name)) });
    }

    const tips = prepFor(plan.prep_tips, day + 1);
    if (tips.length && day < total) {
      const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), EVENING_HOUR);
      out.push({ at, title: `${translate(lang, 'buddy.name')}: ${text.evening}`, body: text.prep(tips) });
    }
  }
  return out.filter((r) => r.at.getTime() > now.getTime()).sort((a, b) => a.at.getTime() - b.at.getTime());
}
