/**
 * The journey: where you are, how you got there, and how you get back.
 *
 * A tiny navigation state machine (a stack of routes plus the direction of the
 * last move, so the shell can slide forward or back). No router dependency —
 * a reducer is enough for a dozen screens and is trivially testable.
 *
 * Pure — unit-tested in tests/journey.test.ts.
 */
import type { PlusFeature, Slot } from '../api';
import type { Question } from './validation';
import type { SetupStep } from './profile';

export type TabName = 'week' | 'grocery' | 'chat' | 'pantry' | 'profile';

export type Route =
  | { name: 'intro' }
  | { name: 'welcome' }
  | { name: 'planner'; step?: Question }
  | { name: 'building' }
  | { name: 'week' }
  | { name: 'grocery' }
  | { name: 'chat' }
  | { name: 'pantry' }
  | { name: 'profile' }
  | { name: 'recipe'; recipeId: string; servings: number; day?: number; slot?: Slot }
  | { name: 'cook'; recipeId: string; servings: number; day?: number; slot?: Slot }
  | { name: 'swap'; day: number; slot: Slot }
  | { name: 'signin'; reason?: 'save' | 'chat' | 'pantry' | 'household' | 'history' }
  /** Account setup after sign-up; `edit` opens on the review to change a saved profile. */
  | { name: 'setup'; edit?: boolean; step?: SetupStep }
  | { name: 'household' }
  | { name: 'favourites' }
  | { name: 'wrap' }
  | { name: 'plus'; feature?: PlusFeature };

export type Direction = 'forward' | 'back' | 'fade';

export interface JourneyState {
  stack: Route[];
  direction: Direction;
  /** Bumps on every move so the shell can re-run its entrance animation. */
  seq: number;
}

export type JourneyAction =
  | { type: 'push'; route: Route }
  | { type: 'replace'; route: Route }
  | { type: 'back' }
  | { type: 'tab'; tab: TabName }
  | { type: 'reset'; route: Route }
  /** Pop back to the closest route with this name, or reset to it. */
  | { type: 'popTo'; name: Route['name'] };

export const TABS: TabName[] = ['week', 'grocery', 'chat', 'pantry', 'profile'];

export function isTab(name: Route['name']): name is TabName {
  return (TABS as string[]).includes(name);
}

export const initialJourney: JourneyState = { stack: [{ name: 'welcome' }], direction: 'fade', seq: 0 };

export function current(state: JourneyState): Route {
  return state.stack[state.stack.length - 1];
}

export function canGoBack(state: JourneyState): boolean {
  return state.stack.length > 1;
}

export function journeyReducer(state: JourneyState, action: JourneyAction): JourneyState {
  const seq = state.seq + 1;
  switch (action.type) {
    case 'push': {
      const top = current(state);
      // Double-taps must not stack the same screen twice.
      if (JSON.stringify(top) === JSON.stringify(action.route)) return state;
      return { stack: [...state.stack, action.route], direction: 'forward', seq };
    }
    case 'replace':
      return { stack: [...state.stack.slice(0, -1), action.route], direction: 'fade', seq };
    case 'back': {
      if (state.stack.length <= 1) return state;
      return { stack: state.stack.slice(0, -1), direction: 'back', seq };
    }
    case 'tab': {
      if (current(state).name === action.tab && state.stack.length === 1) return state;
      return { stack: [{ name: action.tab }], direction: 'fade', seq };
    }
    case 'reset':
      return { stack: [action.route], direction: 'fade', seq };
    case 'popTo': {
      for (let i = state.stack.length - 1; i >= 0; i--) {
        if (state.stack[i].name === action.name) {
          if (i === state.stack.length - 1) return state;
          return { stack: state.stack.slice(0, i + 1), direction: 'back', seq };
        }
      }
      return { stack: [{ name: action.name } as Route], direction: 'fade', seq };
    }
    default:
      return state;
  }
}

/** Which tab is lit in the tab bar for a route (detail screens light their parent). */
export function activeTab(route: Route): TabName | null {
  if (isTab(route.name)) return route.name;
  return null;
}

/** Screens that sit inside the tabbed part of the app show the tab bar. */
export function showsTabBar(route: Route): boolean {
  return isTab(route.name);
}

/** Screens that only make sense with a week in memory. */
export function needsPlan(route: Route): boolean {
  return ['week', 'grocery', 'chat', 'swap', 'cook'].includes(route.name);
}

/**
 * The three-stage journey every plan goes through, shown as a strip on the
 * week screen: plan it, shop for it, cook it.
 */
export type Stage = 'plan' | 'shop' | 'cook';

export function journeyStage(progress: { bought: number; toBuy: number; cooked: number; meals: number }): Stage {
  if (progress.toBuy > 0 && progress.bought < progress.toBuy) return 'shop';
  return 'cook';
}
