import { describe, expect, it } from 'vitest';
import {
  activeTab,
  canGoBack,
  current,
  initialJourney,
  journeyReducer,
  journeyStage,
  needsPlan,
  showsTabBar,
  type JourneyAction,
  type JourneyState,
} from '../src/logic/journey';

const run = (...actions: JourneyAction[]): JourneyState => actions.reduce(journeyReducer, initialJourney);
const names = (s: JourneyState) => s.stack.map((r) => r.name);

describe('journey reducer', () => {
  it('starts on the welcome screen with nowhere to go back to', () => {
    expect(current(initialJourney).name).toBe('welcome');
    expect(canGoBack(initialJourney)).toBe(false);
  });

  it('walks welcome → planner → building → week', () => {
    const s = run(
      { type: 'push', route: { name: 'planner' } },
      { type: 'push', route: { name: 'building' } },
      { type: 'reset', route: { name: 'week' } },
    );
    expect(names(s)).toEqual(['week']);
    expect(s.direction).toBe('fade');
    expect(s.seq).toBe(3);
  });

  it('ignores a double tap that pushes the same screen twice', () => {
    const once = run({ type: 'push', route: { name: 'planner' } });
    expect(journeyReducer(once, { type: 'push', route: { name: 'planner' } })).toBe(once);
    // A different step is a different screen.
    expect(names(journeyReducer(once, { type: 'push', route: { name: 'planner', step: 'kitchen' } }))).toHaveLength(3);
  });

  it('goes back with a back animation and stops at the root', () => {
    const s = run({ type: 'push', route: { name: 'planner' } }, { type: 'back' });
    expect(names(s)).toEqual(['welcome']);
    expect(s.direction).toBe('back');
    expect(journeyReducer(s, { type: 'back' })).toBe(s);
  });

  it('switching tabs clears the stack, but re-tapping the same tab does nothing', () => {
    const deep = run(
      { type: 'reset', route: { name: 'week' } },
      { type: 'push', route: { name: 'recipe', recipeId: 'r1', servings: 1 } },
    );
    const shop = journeyReducer(deep, { type: 'tab', tab: 'grocery' });
    expect(names(shop)).toEqual(['grocery']);
    expect(journeyReducer(shop, { type: 'tab', tab: 'grocery' })).toBe(shop);
    // Re-tapping your own tab from a detail screen takes you to its top.
    expect(names(journeyReducer(deep, { type: 'tab', tab: 'week' }))).toEqual(['week']);
  });

  it('replace swaps the top screen only', () => {
    const s = run({ type: 'push', route: { name: 'signin' } }, { type: 'replace', route: { name: 'household' } });
    expect(names(s)).toEqual(['welcome', 'household']);
  });

  it('popTo returns to the week after cooking', () => {
    const s = run(
      { type: 'reset', route: { name: 'week' } },
      { type: 'push', route: { name: 'recipe', recipeId: 'r1', servings: 1 } },
      { type: 'push', route: { name: 'cook', recipeId: 'r1', servings: 1 } },
      { type: 'popTo', name: 'week' },
    );
    expect(names(s)).toEqual(['week']);
    expect(s.direction).toBe('back');
  });

  it('popTo resets when the route is not in the stack', () => {
    const s = run({ type: 'push', route: { name: 'planner' } }, { type: 'popTo', name: 'week' });
    expect(names(s)).toEqual(['week']);
  });
});

describe('route helpers', () => {
  it('shows the tab bar only on the five tabs', () => {
    expect(showsTabBar({ name: 'week' })).toBe(true);
    expect(showsTabBar({ name: 'profile' })).toBe(true);
    expect(showsTabBar({ name: 'recipe', recipeId: 'x', servings: 1 })).toBe(false);
    expect(showsTabBar({ name: 'planner' })).toBe(false);
    expect(activeTab({ name: 'chat' })).toBe('chat');
    expect(activeTab({ name: 'welcome' })).toBeNull();
  });

  it('knows which screens need a plan', () => {
    expect(needsPlan({ name: 'grocery' })).toBe(true);
    expect(needsPlan({ name: 'pantry' })).toBe(false);
  });

  it('moves from shop to cook once everything is bought', () => {
    expect(journeyStage({ bought: 3, toBuy: 28, cooked: 0, meals: 21 })).toBe('shop');
    expect(journeyStage({ bought: 28, toBuy: 28, cooked: 0, meals: 21 })).toBe('cook');
    expect(journeyStage({ bought: 0, toBuy: 0, cooked: 0, meals: 21 })).toBe('cook');
  });
});
