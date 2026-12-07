import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { api, type ExtraGroceryItem, type Plan, type PlanInput } from '../../api';
import { useAuth } from '../AuthProvider';
import { rememberGuestPlan, syncReminders, defaultSettings, keys, readJson, writeJson, type Settings } from '../../services';
import { initialJourney, journeyReducer, type JourneyAction, type JourneyState, type Route, type TabName, mealKey, logCooked, mergeExtras, removeExtrasByName } from '../../logic';
import { usePersisted } from '../../hooks';

/**
 * Everything the journey shares: the week in hand, what you've bought and
 * cooked, your pantry, and where you are. Screens read it with `useApp()`
 * instead of threading a dozen props through the shell.
 */
interface AppState {
  journey: JourneyState;
  go: (route: Route) => void;
  back: () => void;
  tab: (tab: TabName) => void;
  reset: (route: Route) => void;
  replace: (route: Route) => void;
  dispatch: React.Dispatch<JourneyAction>;

  plan: Plan | null;
  setPlan: (plan: Plan | null) => void;
  /** True while a saved week is being fetched on launch. */
  restoringPlan: boolean;

  /** Answers from the last planner run; the planner starts from these. */
  draft: PlanInput | null;
  setDraft: (input: PlanInput) => void;

  pantry: Record<string, number>;
  setPantry: (next: Record<string, number>) => void;

  /** Prices the user paid at their own market (ingredient id → ₹/kg); every new plan uses them. */
  prices: Record<string, number>;
  setPrices: (next: Record<string, number>) => void;

  /** Items added to the shopping list by hand or by the assistant. Kept on this device. */
  extras: ExtraGroceryItem[];
  addExtras: (items: ExtraGroceryItem[]) => void;
  /** Removes extras matching these names; returns how many went. */
  removeExtras: (names: string[]) => number;
  clearExtras: () => void;

  bought: Record<string, boolean>;
  toggleBought: (ingredientId: string) => void;
  setBought: (next: Record<string, boolean>) => void;

  cooked: Record<string, boolean>;
  markCooked: (m: { day: number; slot: string }, on?: boolean) => void;

  settings: Settings;
  setSettings: (next: Settings) => void;

  /** Days with something cooked, for the streak. */
  cookLog: string[];

  /** True when the week on screen is the "Peek at a sample week" plan. */
  isSample: boolean;
  /** Build the sample week: default answers, straight to the building screen. */
  buildSample: () => void;
  /** Set by buildSample so the building screen can tag the result. */
  sampleNext: boolean;
  markSample: (planId: string | null) => void;
}

/** The answers behind "Peek at a sample week": one person, a normal week. */
export const SAMPLE_INPUT: PlanInput = {
  budget_inr: 1000,
  duration_days: 7,
  slots: ['breakfast', 'lunch', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove', 'pressure_cooker'],
  diet: 'veg',
  goal: 'balanced',
};

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

export function AppProvider({ children, startAt }: { children: React.ReactNode; startAt?: Route }) {
  const { user } = useAuth();
  const [journey, dispatch] = useReducer(journeyReducer, initialJourney, (s) => (startAt ? { ...s, stack: [startAt] } : s));
  const [plan, setPlanState] = useState<Plan | null>(null);
  const [restoringPlan, setRestoringPlan] = useState(true);
  const [draft, setDraft] = useState<PlanInput | null>(null);
  const [pantry, setPantry] = useState<Record<string, number>>({});
  const [prices, setPrices] = usePersisted<Record<string, number>>(keys.prices, {});
  const [bought, setBought] = usePersisted<Record<string, boolean>>(plan ? keys.bought(plan.id) : null, {});
  const [cooked, setCooked] = usePersisted<Record<string, boolean>>(plan ? keys.cooked(plan.id) : null, {});
  const [settings, setSettings] = usePersisted<Settings>(keys.settings, defaultSettings);
  const [cookLog, setCookLog] = usePersisted<string[]>(keys.cookLog, []);
  const [extras, setExtras] = usePersisted<ExtraGroceryItem[]>(keys.groceryExtras, []);
  const [samplePlanId, setSamplePlanId] = usePersisted<string | null>(keys.samplePlan, null);
  const [sampleNext, setSampleNext] = useState(false);

  // Reopen the last week on launch, so the app picks up where you left off.
  useEffect(() => {
    let alive = true;
    (async () => {
      const id = await readJson<string | null>(keys.lastPlan, null);
      if (!id) {
        if (alive) setRestoringPlan(false);
        return;
      }
      try {
        const saved = await api.getPlan(id);
        if (alive) {
          setPlanState(saved);
          setDraft(saved.input);
        }
      } catch {
        // Gone (in-memory server restarted, or deleted): start fresh, quietly.
        await writeJson(keys.lastPlan, null);
      } finally {
        if (alive) setRestoringPlan(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // A signed-in pantry lives on the server and is folded into every new plan.
  // It belongs to the account: when the account changes (sign-out, a session
  // that expired, or someone else signing in on this phone) the old shelf goes.
  const pantryOwner = useRef<string | null>(null);
  useEffect(() => {
    const id = user?.id ?? null;
    if (pantryOwner.current && pantryOwner.current !== id) setPantry({});
    pantryOwner.current = id;
    if (!user) return;
    let alive = true;
    api
      .pantry()
      .then((rows) => {
        if (!alive) return;
        const next: Record<string, number> = {};
        for (const row of rows) next[row.ingredient_id] = row.qty_g;
        setPantry(next);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [user]);

  // Keep the phone's reminders in step with the week and the switch.
  useEffect(() => {
    void syncReminders(plan, settings.reminders, settings.lang ?? 'en');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id, settings.reminders, settings.lang]);

  const setPlan = useCallback(
    (next: Plan | null) => {
      setPlanState(next);
      void writeJson(keys.lastPlan, next?.id ?? null);
      if (next && !user && next.id) void rememberGuestPlan(next.id);
    },
    [user],
  );

  const value = useMemo<AppState>(
    () => ({
      journey,
      dispatch,
      go: (route) => dispatch({ type: 'push', route }),
      back: () => dispatch({ type: 'back' }),
      tab: (t) => dispatch({ type: 'tab', tab: t }),
      reset: (route) => dispatch({ type: 'reset', route }),
      replace: (route) => dispatch({ type: 'replace', route }),
      plan,
      setPlan,
      restoringPlan,
      draft,
      setDraft,
      pantry,
      setPantry,
      prices,
      setPrices,
      extras,
      addExtras: (items) => setExtras((x) => mergeExtras(x, items)),
      removeExtras: (names) => {
        const { kept, removed } = removeExtrasByName(extras, names);
        if (removed.length > 0) setExtras(kept);
        return removed.length;
      },
      clearExtras: () => setExtras([]),
      bought,
      setBought,
      toggleBought: (id) => setBought((b) => ({ ...b, [id]: !b[id] })),
      cooked,
      markCooked: (m, on = true) => {
        setCooked((c) => ({ ...c, [mealKey(m as { day: number; slot: never })]: on }));
        if (on) setCookLog((l) => logCooked(l, new Date()));
      },
      settings,
      setSettings,
      cookLog,
      isSample: !!plan && plan.id === samplePlanId,
      sampleNext,
      buildSample: () => {
        setDraft(SAMPLE_INPUT);
        setSampleNext(true);
        dispatch({ type: 'push', route: { name: 'building' } });
      },
      markSample: (id) => {
        setSamplePlanId(id);
        setSampleNext(false);
      },
    }),
    [journey, plan, setPlan, restoringPlan, draft, pantry, prices, setPrices, extras, setExtras, bought, setBought, cooked, setCooked, settings, setSettings, cookLog, setCookLog, samplePlanId, setSamplePlanId, sampleNext],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
