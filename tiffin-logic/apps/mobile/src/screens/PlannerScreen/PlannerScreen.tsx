import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Diet, Goal, PlanInput, Slot } from '../../api';
import { useApp, useAuth, usePlus, useProfile } from '../../providers';
import { Banner, BrushLabel, IdliStand, WetGrinder, Chip, FieldRow, InlineError, IconButton, MascotSays, type Mood, PrimaryButton, ProgressBar, Screen, Stepper, Tap } from '../../components';
import { useShake, useVoice } from '../../hooks';
import { DIET_SHORT, GOAL_LABEL, SHORT_APPLIANCE, daysLabel, dietsLabel, peopleLabel, primaryDiet, rupees, sortDiets } from '../../utils';
import { haptic, outsideRanchi } from '../../services';
import { DIET_HI, GOAL_HI, useT, type Key } from '../../i18n';
import { parseSpokenRupees, planInputFromProfile, profileExtras, LIMITS, QUESTIONS, budgetTightness, firstInvalidStep, hasErrors, parseRupees, perMealPreview, questionIndex, stepErrors, validatePlanner, type FieldErrors, type PlannerDraft, type Question } from '../../logic';
import { ArrowLeft, Barbell, BowlFood, BowlSteam, Hamburger, CalendarBlank, Check, Coffee, Cookie, CookingPot, Egg, Fire, Flame, ForkKnife, Heart, Leaf, Lightning, Moon, Oven, Plant, Scales, Sliders, Sun, Target, Users, Wind, Microphone, Bread, Timer } from '../../constants';
import { colors, font, icon as iconSize, radius, space, type } from '../../theme';

const NATIVE = Platform.OS !== 'web';

const DIETS: Diet[] = ['veg', 'egg', 'nonveg', 'jain', 'vegan'];
const GOALS: Goal[] = ['balanced', 'high_protein', 'weight_loss', 'muscle_gain', 'diabetic_friendly'];
const SLOTS: Slot[] = ['breakfast', 'lunch', 'evening_snack', 'dinner'];
/** Ordered roughly by how common they are in Indian kitchens, so the usual ones come first. */
const APPLIANCES = [
  'stove',
  'pressure_cooker',
  'mixer',
  'microwave',
  'rice_cooker',
  'kettle',
  'toaster',
  'sandwich_maker',
  'idli_steamer',
  'wet_grinder',
  'airfryer',
  'oven',
];
const QUICK_BUDGETS = [500, 750, 1000, 1500, 2500];

const SLOT_ICON: Record<Slot, (on: boolean) => React.ReactNode> = {
  breakfast: (on) => <Coffee size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  lunch: (on) => <Sun size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  evening_snack: (on) => <Cookie size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  dinner: (on) => <Moon size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
};

const APPLIANCE_ICON: Record<string, (on: boolean) => React.ReactNode> = {
  stove: (on) => <Flame size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  pressure_cooker: (on) => <CookingPot size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  microwave: (on) => <Timer size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  mixer: (on) => <Lightning size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  airfryer: (on) => <Wind size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  kettle: (on) => <Coffee size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  toaster: (on) => <Bread size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  oven: (on) => <Oven size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  rice_cooker: (on) => <BowlSteam size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  sandwich_maker: (on) => <Hamburger size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  idli_steamer: (on) => <IdliStand size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
  wet_grinder: (on) => <WetGrinder size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />,
};

const DAY_CHOICES: { days: 3 | 5 | 7 | 14 | 15 | 30; badge?: boolean }[] = [
  { days: 3 },
  { days: 5 },
  { days: 7, badge: true },
  { days: 14 },
  { days: 15 },
  { days: 30 },
];
const isPresetDays = (n: number) => DAY_CHOICES.some((d) => d.days === n);

const DIET_ICON: Record<Diet, React.ReactNode> = {
  veg: <Leaf size={22} color={colors.leaf} weight="duotone" />,
  egg: <Egg size={22} color={colors.amberDark} weight="duotone" />,
  nonveg: <BowlFood size={22} color={colors.red} weight="duotone" />,
  jain: <Plant size={22} color={colors.leaf} weight="duotone" />,
  vegan: <Leaf size={22} color={colors.tealDark} weight="duotone" />,
};

const GOAL_ICON: Record<Goal, React.ReactNode> = {
  balanced: <Scales size={22} color={colors.red} weight="duotone" />,
  high_protein: <Barbell size={22} color={colors.red} weight="duotone" />,
  weight_loss: <Fire size={22} color={colors.red} weight="duotone" />,
  muscle_gain: <Lightning size={22} color={colors.red} weight="duotone" />,
  diabetic_friendly: <Heart size={22} color={colors.red} weight="duotone" />,
};

const TOTAL = QUESTIONS.length;
const ASKED = TOTAL - 1; // questions before the review
/** Pause on a tapped single-choice answer so the tick is seen before moving on. */
const AUTO_ADVANCE_MS = 260;

/**
 * 02 · Planner — Tiffin Buddy asks one question per screen, reacts to each answer,
 * and ends on a review you can edit line by line.
 */
export function PlannerScreen({ initialStep }: { initialStep?: Question }) {
  const { draft: lastDraft, setDraft, go, back, plan, pantry, settings, sampleNext, markSample } = useApp();
  const { user } = useAuth();
  const { profile } = useProfile();
  // No earlier answers on this device: start from the account's profile.
  const draft = lastDraft ?? (profile?.onboarded ? planInputFromProfile(profile) : null);
  const plus = usePlus();
  // Free (and guest) plans run up to 7 days; 14 and 30 are Plus.
  const maxDays = plus.entitlements?.limits.max_days ?? 7;
  const { t, lang, display } = useT();
  const dietName = (d: Diet) => (lang === 'hi' ? DIET_HI[d] : DIET_SHORT[d]);
  const goalName = (g: Goal) => (lang === 'hi' ? GOAL_HI[g] : GOAL_LABEL[g]);
  const daysName = (n: number) => (lang === 'hi' ? (n === 7 ? '1 हफ़्ता' : n === 14 ? '2 हफ़्ते' : n === 30 ? '1 महीना' : `${n} दिन`) : daysLabel(n));
  const peopleName = (a: number, c: number) => (lang === 'hi' ? `${a} बड़े${c ? `, ${c} बच्चे` : ''}` : peopleLabel(a, c));
  const [step, setStep] = useState(() => questionIndex(initialStep));
  // Opened at a single question (from Profile or the review): finish back on the review.
  const [editing, setEditing] = useState(() => !!initialStep && initialStep !== 'budget' && initialStep !== 'review');
  const [touched, setTouched] = useState<Record<number, boolean>>({});
  const [shakeX, shake] = useShake();
  const dir = useRef(1);
  const auto = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (auto.current && clearTimeout(auto.current)), []);

  const [form, setForm] = useState<PlannerDraft>(() => ({
    budget: String(draft?.budget_inr ?? 1000),
    days: draft?.duration_days ?? 7,
    slots: draft?.slots ?? ['breakfast', 'lunch', 'dinner'],
    adults: draft?.adults ?? 1,
    children: draft?.children ?? 0,
    appliances: draft?.appliances ?? ['stove', 'pressure_cooker'],
    diets: draft?.diets?.length ? draft.diets : [draft?.diet ?? 'veg'],
    goal: draft?.goal ?? 'balanced',
  }));
  // Custom length: open when chosen, or when the saved plan's length isn't one of the presets.
  const [customDays, setCustomDays] = useState(() => !isPresetDays(draft?.duration_days ?? 7));
  const set = <K extends keyof PlannerDraft>(key: K, value: PlannerDraft[K]) => setForm((f) => ({ ...f, [key]: value }));
  const toggleIn = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const q = QUESTIONS[step];
  const isReview = q === 'review';
  const errors = useMemo(() => validatePlanner(form), [form]);
  const shown: FieldErrors = isReview ? errors : touched[step] ? stepErrors(errors, step) : {};

  const people = form.adults + form.children;
  const perMeal = perMealPreview(form.budget, form.days, form.slots.length, people);
  const tight = budgetTightness(perMeal);
  const pantryCount = Object.keys(pantry).length;
  // Grid order (most common first), so the two shown in the review are the familiar ones.
  const kitchenOwned = APPLIANCES.filter((a) => form.appliances.includes(a));
  const kitchenNames = kitchenOwned.map((a) => t(`appliance.${a}` as Key));
  // One-word names ("Stove", "Cooker") so two fit beside the "+N" pill.
  const kitchenShort = lang === 'hi' ? kitchenNames : kitchenOwned.map((a) => SHORT_APPLIANCE[a] ?? t(`appliance.${a}` as Key));

  // Slide the question in from the side we're moving towards.
  const enter = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [step, enter]);

  const moveTo = (next: number) => {
    if (auto.current) clearTimeout(auto.current);
    dir.current = next >= step ? 1 : -1;
    setStep(next);
  };

  const goBack = () => {
    if (editing && !isReview) {
      setEditing(false);
      moveTo(TOTAL - 1);
    } else if (step > 0) moveTo(step - 1);
    else back();
  };

  // Android's back button walks back through the questions, like the arrow.
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goBackRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  // Say the budget: "fifteen hundred", "ek hazaar", "₹1,500".
  const [heard, setHeard] = useState<string | null>(null);
  const voice = useVoice((text) => {
    setHeard(text);
    const amount = parseSpokenRupees(text);
    if (amount > 0) {
      set('budget', String(Math.min(999999, amount)));
      haptic.select();
    }
  }, lang === 'hi' ? 'hi-IN' : 'en-IN');

  const next = () => {
    const mine = stepErrors(errors, step);
    if (hasErrors(mine)) {
      setTouched((t) => ({ ...t, [step]: true }));
      shake();
      return;
    }
    if (editing) {
      setEditing(false);
      moveTo(TOTAL - 1);
    } else moveTo(step + 1);
  };

  /** Single-choice answers move on by themselves after a beat. */
  const pickAndGo = (apply: () => void) => {
    apply();
    if (auto.current) clearTimeout(auto.current);
    auto.current = setTimeout(() => {
      if (editing) {
        setEditing(false);
        moveTo(TOTAL - 1);
      } else moveTo(step + 1);
    }, AUTO_ADVANCE_MS);
  };

  const edit = (target: Question) => {
    setEditing(true);
    moveTo(questionIndex(target));
  };

  const build = () => {
    if (hasErrors(errors)) {
      const at = firstInvalidStep(errors) ?? 0;
      setTouched((t) => ({ ...t, [at]: true }));
      setEditing(true);
      moveTo(at);
      shake();
      return;
    }
    if (form.days > maxDays) {
      go({ name: 'plus', feature: 'long_plans' });
      return;
    }
    const input: PlanInput = {
      budget_inr: parseRupees(form.budget),
      duration_days: form.days,
      slots: SLOTS.filter((s) => form.slots.includes(s)),
      adults: form.adults,
      children: form.children,
      appliances: form.appliances,
      // `diet` speaks for the table (older servers read only it); `diets` only when there is a mix.
      diet: primaryDiet(form.diets),
      ...(form.diets.length > 1 ? { diets: sortDiets(form.diets) } : {}),
      goal: form.goal,
      // Tastes, skill and ingredients to leave out come from the profile.
      ...profileExtras(profile),
    };
    setDraft(input);
    if (sampleNext) markSample(null); // a real plan, not the sample
    go({ name: 'building' });
  };

  /* --------------------------- what Tiffin Buddy says --------------------------- */

  const says = ((): { text: string; sub?: string; mood: Mood } => {
    switch (q) {
      case 'budget': {
        const text = `${step === 0 && !draft ? t('planner.namaste') : ''}${t('planner.q.budget')}`;
        if (shown.budget) return { text, sub: t('planner.budget.oops'), mood: 'oops' };
        if (parseRupees(form.budget) === 0) return { text, sub: t('planner.budget.empty'), mood: 'think' };
        if (tight === 'very_tight') return { text, sub: t('planner.budget.veryTight'), mood: 'oops' };
        if (tight === 'tight') return { text, sub: t('planner.budget.tight'), mood: 'think' };
        return { text, sub: t('planner.budget.ok'), mood: 'saving' };
      }
      case 'days':
        return { text: t('planner.q.days'), sub: t('planner.days.sub'), mood: 'planning' };
      case 'meals': {
        const n = form.slots.length;
        if (shown.slots) return { text: t('planner.q.meals'), sub: t('planner.meals.oops'), mood: 'oops' };
        return { text: t('planner.q.meals'), sub: n === 0 ? t('planner.meals.none') : n === 1 ? t('planner.meals.one') : t('planner.meals.many', { n }), mood: n ? 'eating' : 'think' };
      }
      case 'people':
        if (shown.people) return { text: t('planner.q.people'), sub: t('planner.people.oops'), mood: 'oops' };
        return { text: t('planner.q.people'), sub: people === 1 ? t('planner.people.one') : t('planner.people.many', { n: people }), mood: people > 2 ? 'cheer' : 'happy' };
      case 'kitchen':
        if (shown.appliances) return { text: t('planner.q.kitchen'), sub: t('planner.kitchen.oops'), mood: 'oops' };
        return {
          text: t('planner.q.kitchen'),
          sub: form.appliances.includes('pressure_cooker') ? t('planner.kitchen.cooker') : t('planner.kitchen.other'),
          mood: 'cooking',
        };
      case 'diet':
        if (shown.diets) return { text: t('planner.q.diet'), sub: t('planner.diet.none'), mood: 'oops' };
        return { text: t('planner.q.diet'), sub: t('planner.diet.sub'), mood: 'eating' };
      case 'goal':
        return { text: t('planner.q.goal'), sub: t('planner.goal.sub'), mood: form.goal === 'balanced' ? 'think' : 'healthy' };
      default:
        return hasErrors(errors)
          ? { text: t('planner.review.fixTitle'), sub: t('planner.review.fixSub'), mood: 'oops' }
          : { text: t('planner.review.title'), sub: t('planner.review.sub'), mood: 'planning' };
    }
  })();

  /* ------------------------------- footer -------------------------------- */

  const hint = parseRupees(form.budget) === 0 ? t('planner.hint.add') : perMeal > 0 ? t('planner.hint.per', { amount: rupees(perMeal) }) : t('planner.hint.pick');
  const footer = (
    <View style={styles.footer}>
      <BrushLabel color={colors.amberSoft} style={styles.hint}>
        <Text style={styles.hintText} numberOfLines={1} testID="per-meal">
          {hint}
        </Text>
      </BrushLabel>
      {isReview ? (
        <PrimaryButton title={plan ? t('planner.rebuild') : t('planner.build')} onPress={build} compact testID="planner-build" style={styles.nextBtn} />
      ) : (
        <PrimaryButton title={editing ? t('planner.done') : t('planner.next')} onPress={next} compact testID="planner-next" style={styles.nextBtn} />
      )}
    </View>
  );

  /* ------------------------------- screen -------------------------------- */

  return (
    <Screen footer={footer} focus testID="screen-planner">
      <View style={styles.top}>
        <View style={{ marginLeft: -10 }}>
          <IconButton onPress={goBack} label={step === 0 ? 'Go back' : 'Previous question'} testID="back">
            <ArrowLeft size={iconSize.md} color={colors.ink} weight="bold" />
          </IconButton>
        </View>
        <ProgressBar value={isReview ? 100 : ((step + 1) / (ASKED + 1)) * 100} style={styles.progress} />
        <Text style={styles.count} accessibilityLabel={isReview ? 'Review' : `Question ${step + 1} of ${ASKED}`}>
          {isReview ? t('planner.review') : `${step + 1}/${ASKED}`}
        </Text>
      </View>

      <Animated.View
        style={{
          opacity: enter,
          transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [dir.current * 24, 0] }) }],
        }}
      >
        <MascotSays text={says.text} sub={says.sub} mood={says.mood} titleFont={display} style={styles.says} testID={`question-${q}`} />

        <Animated.View style={{ transform: [{ translateX: shakeX }] }}>
          {q === 'budget' ? (
            <>
              <View style={[styles.amountRow, !!shown.budget && { borderColor: colors.red }]}>
                <Text style={styles.amountRupee}>₹</Text>
                <TextInput
                  value={form.budget}
                  onChangeText={(t: string) => set('budget', t.replace(/[^\d]/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  returnKeyType="next"
                  onSubmitEditing={next}
                  accessibilityLabel="Budget in rupees"
                  accessibilityHint={shown.budget}
                  style={styles.amountInput}
                  placeholder="1000"
                  placeholderTextColor={colors.inkFaint}
                  testID="budget-input"
                  maxLength={6}
                  onBlur={() => setTouched((t) => ({ ...t, 0: true }))}
                />
                <Text style={styles.amountFor}>{t('planner.budget.total')}</Text>
                {voice.supported ? (
                  <Tap
                    onPress={voice.listening ? voice.stop : voice.start}
                    style={[styles.mic, voice.listening && styles.micOn]}
                    accessibilityLabel={voice.listening ? t('planner.budget.listening') : t('planner.budget.say')}
                    testID="budget-voice"
                  >
                    <Microphone size={20} color={voice.listening ? colors.white : colors.red} weight="bold" />
                  </Tap>
                ) : null}
              </View>
              {voice.listening ? <Text style={styles.voiceNote}>{t('planner.budget.listening')}</Text> : heard ? <Text style={styles.voiceNote}>{t('planner.budget.heard', { text: heard })}</Text> : null}
              {shown.budget ? <InlineError message={shown.budget} /> : null}
              <View style={[styles.chipWrap, { marginTop: space.md }]}>
                {QUICK_BUDGETS.map((amount) => (
                  <Chip key={amount} label={rupees(amount)} active={parseRupees(form.budget) === amount} onPress={() => set('budget', String(amount))} testID={`budget-${amount}`} />
                ))}
              </View>
            </>
          ) : null}

          {q === 'days' ? (
            <View style={styles.grid}>
              {DAY_CHOICES.map((d) => (
                <Tile
                  key={d.days}
                  on={!customDays && form.days === d.days}
                  onPress={() =>
                    d.days > maxDays
                      ? go({ name: 'plus', feature: 'long_plans' })
                      : pickAndGo(() => {
                          setCustomDays(false);
                          set('days', d.days);
                        })
                  }
                  title={daysName(d.days)}
                  line={t(`days.${d.days}`)}
                  badge={d.days > maxDays ? 'Plus' : d.badge ? t('days.popular') : undefined}
                  icon={<CalendarBlank size={24} color={!customDays && form.days === d.days ? colors.tealDark : colors.red} weight="duotone" />}
                  role="radio"
                  testID={`days-${d.days}`}
                />
              ))}
              <CustomDays
                on={customDays}
                days={form.days}
                onPick={() => setCustomDays(true)}
                onChange={(n) => set('days', n)}
                title={t('days.custom')}
                line={t('days.custom.line')}
                countLabel={t('days.custom.count')}
                summary={daysName(form.days)}
              />
            </View>
          ) : null}

          {q === 'meals' ? (
            <>
              <View style={styles.grid}>
                {SLOTS.map((slot) => {
                  const on = form.slots.includes(slot);
                  return (
                    <Tile
                      key={slot}
                      on={on}
                      onPress={() => set('slots', toggleIn(form.slots, slot))}
                      title={t(`slot.${slot}`)}
                      line={t(`slot.${slot}.line`)}
                      icon={SLOT_ICON[slot](on)}
                      role="checkbox"
                      testID={`slot-${slot}`}
                    />
                  );
                })}
              </View>
              {shown.slots ? <InlineError message={shown.slots} /> : null}
            </>
          ) : null}

          {q === 'people' ? (
            <>
              <View style={styles.counterCard}>
                <View style={styles.counterRow}>
                  <View>
                    <Text style={styles.counterLabel}>Adults</Text>
                    <Text style={styles.counterHint}>13 years and up</Text>
                  </View>
                  <Stepper value={form.adults} onChange={(n) => set('adults', n)} min={LIMITS.adultsMin} max={LIMITS.adultsMax} label="adults" />
                </View>
                <View style={styles.counterRule} />
                <View style={styles.counterRow}>
                  <View>
                    <Text style={styles.counterLabel}>Children</Text>
                    <Text style={styles.counterHint}>Smaller portions</Text>
                  </View>
                  <Stepper value={form.children} onChange={(n) => set('children', n)} min={LIMITS.childrenMin} max={LIMITS.childrenMax} label="children" />
                </View>
              </View>
              {shown.people ? <InlineError message={shown.people} /> : null}
            </>
          ) : null}

          {q === 'kitchen' ? (
            <>
              <View style={styles.grid}>
                {APPLIANCES.map((item) => {
                  const on = form.appliances.includes(item);
                  return (
                    <Tile
                      key={item}
                      compact
                      on={on}
                      onPress={() => set('appliances', toggleIn(form.appliances, item))}
                      title={t(`appliance.${item}` as Key)}
                      icon={APPLIANCE_ICON[item]?.(on)}
                      role="checkbox"
                      testID={`appliance-${item}`}
                    />
                  );
                })}
              </View>
              {shown.appliances ? <InlineError message={shown.appliances} /> : null}
            </>
          ) : null}

          {q === 'diet' ? (
            <>
              {DIETS.map((d) => (
                <OptionRow key={d} multi icon={DIET_ICON[d]} title={dietName(d)} line={t(`diet.${d}.line`)} on={form.diets.includes(d)} onPress={() => set('diets', toggleIn(form.diets, d))} testID={`diet-${d}`} />
              ))}
              {form.diets.length > 1 ? <Text style={styles.dietMix}>{t('planner.diet.mix')}</Text> : null}
              {shown.diets ? <InlineError message={shown.diets} /> : null}
            </>
          ) : null}

          {q === 'goal'
            ? GOALS.map((g) => (
                <OptionRow key={g} icon={GOAL_ICON[g]} title={goalName(g)} line={t(`goal.${g}.line`)} on={form.goal === g} onPress={() => pickAndGo(() => set('goal', g))} testID={`goal-${g}`} />
              ))
            : null}

          {isReview ? (
            <View style={styles.review}>
              <FieldRow
                icon={<View style={styles.rupeeIcon}><Text style={styles.rupeeGlyph}>₹</Text></View>}
                label={t('planner.row.budget')}
                value={parseRupees(form.budget) > 0 ? rupees(parseRupees(form.budget)) : t('planner.notSet')}
                trailing="edit" onPress={() => edit('budget')}
                error={errors.budget}
              />
              <FieldRow icon={<CalendarBlank size={22} color={colors.red} />} label={t('planner.row.days')} value={daysName(form.days)} trailing="edit" onPress={() => edit('days')} error={errors.days} />
              <FieldRow
                icon={<ForkKnife size={22} color={colors.red} />}
                label={t('planner.row.meals')}
                value={form.slots.length ? SLOTS.filter((s) => form.slots.includes(s)).map((s) => t(`slot.${s}`)).join(', ') : t('planner.nonePicked')}
                trailing="edit" onPress={() => edit('meals')}
                error={errors.slots}
              />
              <FieldRow icon={<Users size={22} color={colors.red} />} label={t('planner.row.people')} value={peopleName(form.adults, form.children)} trailing="edit" onPress={() => edit('people')} error={errors.people} />
              <FieldRow
                icon={<CookingPot size={22} color={colors.red} />}
                label={t('planner.row.kitchen')}
                value={kitchenNames.length ? <ShortList items={kitchenShort} /> : t('planner.nonePicked')}
                valueLabel={kitchenNames.join(', ')}
                trailing="edit" onPress={() => edit('kitchen')}
                error={errors.appliances}
              />
              <FieldRow icon={<Leaf size={22} color={colors.leaf} />} label={t('planner.row.diet')} value={form.diets.length ? dietsLabel(form.diets, lang === 'hi' ? DIET_HI : DIET_SHORT) : t('planner.nonePicked')} trailing="edit" onPress={() => edit('diet')} error={errors.diets} />
              <FieldRow icon={<Target size={22} color={colors.red} />} label={t('planner.row.goal')} value={goalName(form.goal)} trailing="edit" onPress={() => edit('goal')} />

              {pantryCount > 0 ? (
                <Banner tone="success" style={{ marginTop: space.lg }} message={`I will use the ${pantryCount} ${pantryCount === 1 ? 'item' : 'items'} in your pantry before buying more.`} />
              ) : null}
              {tight === 'very_tight' ? (
                <Banner tone="warning" style={{ marginTop: space.md }} message={`About ${rupees(perMeal)} a meal is very tight. The plan will repeat simple dishes.`} />
              ) : null}
              <Text style={styles.note}>
                {user ? 'This plan will be saved to your account.' : 'Planning as a guest. Sign in later and we keep this plan for you.'}{' '}
                {outsideRanchi(settings.area)
                  ? `Prices are Ranchi mandi rates. In ${settings.area!.city}? Set what you pay in Pantry and we cost it your way.`
                  : 'Prices are Ranchi mandi rates.'}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      </Animated.View>
    </Screen>
  );
}

/** A big tappable answer card for the grid questions. */
function Tile({
  on,
  onPress,
  title,
  line,
  icon,
  badge,
  compact,
  role,
  testID,
}: {
  on: boolean;
  onPress: () => void;
  title: string;
  line?: string;
  icon?: React.ReactNode;
  badge?: string;
  compact?: boolean;
  role: 'radio' | 'checkbox';
  testID?: string;
}) {
  return (
    <Tap
      onPress={() => {
        haptic.select();
        onPress();
      }}
      scaleTo={0.95}
      accessibilityRole={role}
      accessibilityState={{ checked: on, selected: on }}
      accessibilityLabel={line ? `${title}. ${line}` : title}
      style={[styles.tile, compact && styles.tileCompact, on && styles.tileOn]}
      testID={testID}
    >
      <View style={styles.tileHead}>
        <View style={[styles.tileIcon, on && { backgroundColor: colors.white }]}>{icon}</View>
        <View style={[role === 'radio' ? styles.radio : styles.box, on && styles.radioOn]}>{on ? <Check size={12} color={colors.white} weight="bold" /> : null}</View>
      </View>
      <Text style={styles.tileTitle} numberOfLines={1}>
        {title}
      </Text>
      {line ? <Text style={styles.tileLine}>{line}</Text> : null}
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Tap>
  );
}

/**
 * The "Custom" choice: a full-width card that opens a day counter in place.
 * Picking it doesn't move on, so there's time to set the number; Next continues.
 */
function CustomDays({
  on,
  days,
  onPick,
  onChange,
  title,
  line,
  countLabel,
  summary,
}: {
  on: boolean;
  days: number;
  onPick: () => void;
  onChange: (n: number) => void;
  title: string;
  line: string;
  countLabel: string;
  summary: string;
}) {
  return (
    <View style={[styles.tile, styles.custom, on && styles.tileOn]}>
      <Tap
        onPress={() => {
          haptic.select();
          onPick();
        }}
        scaleTo={0.98}
        accessibilityRole="radio"
        accessibilityState={{ checked: on, selected: on }}
        accessibilityLabel={`${title}. ${line}`}
        style={styles.customHead}
        testID="days-custom"
      >
        <View style={[styles.tileIcon, on && { backgroundColor: colors.white }]}>
          <Sliders size={24} color={on ? colors.tealDark : colors.red} weight="duotone" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.tileTitle}>{on ? `${title} · ${summary}` : title}</Text>
          <Text style={styles.tileLine}>{line}</Text>
        </View>
        <View style={[styles.radio, on && styles.radioOn]}>{on ? <Check size={12} color={colors.white} weight="bold" /> : null}</View>
      </Tap>
      {on ? (
        <View style={styles.customCount}>
          <Text style={styles.counterLabel}>{countLabel}</Text>
          <Stepper value={days} onChange={onChange} min={LIMITS.daysMin} max={LIMITS.daysMax} label="days" />
        </View>
      ) : null}
    </View>
  );
}

/**
 * A long list squeezed into one review row: the first `show` items, then a
 * "+N" pill for the rest. The full list is on the edit screen one tap away.
 */
function ShortList({ items, show = 2 }: { items: string[]; show?: number }) {
  const extra = items.length - show;
  return (
    <View style={styles.shortList}>
      <Text style={styles.shortListText} numberOfLines={1}>
        {items.slice(0, show).join(', ')}
      </Text>
      {extra > 0 ? (
        <View style={styles.morePill}>
          <Text style={styles.morePillText}>+{extra}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** One answer with an icon and a line of help. `multi`: a checkbox (pick several) instead of a radio. */
function OptionRow({ icon, title, line, on, onPress, testID, multi }: { icon: React.ReactNode; title: string; line: string; on: boolean; onPress: () => void; testID?: string; multi?: boolean }) {
  return (
    <Tap
      onPress={() => {
        haptic.select();
        onPress();
      }}
      scaleTo={0.98}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={{ selected: on, checked: on }}
      accessibilityLabel={`${title}. ${line}`}
      style={[styles.option, on && styles.optionOn]} testID={testID}>
      <View style={[styles.optionIcon, on && { backgroundColor: colors.white }]}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionLine}>{line}</Text>
      </View>
      <View style={[multi ? styles.box : styles.radio, on && styles.radioOn]}>{on ? <Check size={13} color={colors.white} weight="bold" /> : null}</View>
    </Tap>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  progress: { flex: 1 },
  count: { fontFamily: font.bodyBold, fontSize: 14, color: colors.inkSoft, minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'] },

  says: { marginBottom: space.lg },

  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    minHeight: 72,
    backgroundColor: colors.paperWarm,
  },
  amountRupee: { fontFamily: font.bodyBold, fontSize: 30, color: colors.red, marginRight: 6 },
  amountInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.bodyBold,
    fontSize: 34,
    color: colors.ink,
    paddingVertical: 8,
    fontVariant: ['tabular-nums'],
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null),
  },
  amountFor: { fontFamily: font.bodyMedium, fontSize: 14, color: colors.inkFaint },
  mic: { width: 44, height: 44, borderRadius: 22, marginLeft: space.sm, marginRight: -space.sm, backgroundColor: colors.redMist, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: colors.red },
  voiceNote: { ...type.caption, marginTop: space.xs },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 118,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.lineSoft,
    backgroundColor: colors.surface,
  },
  tileCompact: { minHeight: 92 },
  custom: { flexBasis: '100%', minHeight: 0 },
  customHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  customCount: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.line },
  tileOn: { borderColor: colors.teal, backgroundColor: colors.tealMist },
  tileHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: space.sm },
  tileIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.redMist, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { fontFamily: font.bodyBold, fontSize: 16.5, color: colors.ink },
  tileLine: { ...type.caption, color: colors.inkSoft, marginTop: 1 },
  badge: { position: 'absolute', right: space.sm, bottom: space.sm, backgroundColor: colors.amberSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontFamily: font.bodyBold, fontSize: 11.5, color: colors.amberDark },

  counterCard: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.lineSoft, paddingHorizontal: space.lg },
  counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.lg },
  counterRule: { height: 1, backgroundColor: colors.lineSoft },
  counterLabel: { fontFamily: font.bodySemi, fontSize: 17, color: colors.ink },
  counterHint: { ...type.caption },

  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.lineSoft, backgroundColor: colors.surface, marginBottom: space.sm },
  optionOn: { borderColor: colors.teal, backgroundColor: colors.tealMist },
  optionIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.paperWarm, alignItems: 'center', justifyContent: 'center' },
  optionTitle: { fontFamily: font.bodyBold, fontSize: 15.5, color: colors.ink },
  optionLine: { ...type.caption, color: colors.inkSoft },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.8, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.8, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  dietMix: { ...type.small, marginTop: space.xs, marginHorizontal: space.xs },
  radioOn: { backgroundColor: colors.teal, borderColor: colors.teal },

  review: { marginTop: -space.sm },
  shortList: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 6 },
  shortListText: { fontFamily: font.bodyBold, fontSize: 15.5, color: colors.ink, flexShrink: 1, textAlign: 'right' },
  morePill: { backgroundColor: colors.tealMist, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 1, borderWidth: 1, borderColor: colors.teal },
  morePillText: { fontFamily: font.bodyBold, fontSize: 13, color: colors.tealDark, fontVariant: ['tabular-nums'] },
  rupeeIcon: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center' },
  rupeeGlyph: { fontFamily: font.bodyBold, fontSize: 14, color: colors.white, marginTop: -1 },

  note: { ...type.caption, marginTop: space.lg },

  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  hint: { transform: [{ rotate: '-2deg' }], flexShrink: 1 },
  hintText: { fontFamily: font.bodyBold, fontSize: 15, color: colors.ink },
  nextBtn: { minWidth: 140 },
});
