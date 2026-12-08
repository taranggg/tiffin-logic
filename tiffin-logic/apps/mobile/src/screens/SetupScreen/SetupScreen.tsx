import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  api,
  type Cuisine,
  type Diet,
  type Goal,
  type IngredientInfo,
  type Skill,
  type Slot,
  type SpiceLevel,
} from '../../api';
import { useApp, useAuth, useFeedback, useProfile } from '../../providers';
import { detectArea } from '../../services';
import {
  Banner,
  Chip,
  ErrorNote,
  Field,
  FieldRow,
  IconButton,
  InlineError,
  MascotSays,
  type Mood,
  PrimaryButton,
  ProgressBar,
  Screen,
  Stepper,
  Tap,
  TextLink,
} from '../../components';
import { useShake } from '../../hooks';
import { useT, type Key } from '../../i18n';
import {
  ALLERGY_GROUPS,
  CUISINES,
  CUISINE_LABEL,
  LIMITS,
  SETUP_STEPS,
  SKILLS,
  SPICE_LEVELS,
  draftFromProfile,
  firstSetupStepWithError,
  groupOn,
  hasErrors,
  looseIds,
  newProfileDraft,
  parseRupees,
  planInputFromProfile,
  searchIngredients,
  setupStepErrors,
  toProfileInput,
  toggleGroup,
  toggleId,
  validateProfile,
  type ProfileDraft,
  type SetupStep,
} from '../../logic';
import {
  ArrowLeft,
  Barbell,
  BowlFood,
  ChefHat,
  Check,
  CookingPot,
  Egg,
  Fire,
  ForkKnife,
  Heart,
  Leaf,
  Lightning,
  MapPin,
  MagnifyingGlass,
  Pepper,
  Phone,
  Plant,
  Prohibit,
  Scales,
  Target,
  Translate,
  User,
  Users,
  Wallet,
  X,
} from '../../constants';
import {
  APPLIANCE_LABEL,
  DIET_SHORT,
  GOAL_LABEL,
  SLOT_LABEL,
  dietsLabel,
  displayName,
  peopleLabel,
  rupees,
  titleCase,
} from '../../utils';
import { colors, font, icon as iconSize, radius, space, type } from '../../theme';

const NATIVE = Platform.OS !== 'web';
const DIETS: Diet[] = ['veg', 'egg', 'nonveg', 'jain', 'vegan'];
const GOALS: Goal[] = ['balanced', 'high_protein', 'weight_loss', 'muscle_gain', 'diabetic_friendly'];
const SLOTS: Slot[] = ['breakfast', 'lunch', 'evening_snack', 'dinner'];
const APPLIANCES = Object.keys(APPLIANCE_LABEL);
const QUICK_BUDGETS = [500, 750, 1000, 1500, 2500];
const ASKED = SETUP_STEPS.length - 1;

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

const SPICE_COPY: Record<SpiceLevel, { title: string; line: string }> = {
  mild: { title: 'Mild', line: 'Gentle on the chilli, good for children' },
  medium: { title: 'Medium', line: 'Everyday home cooking' },
  hot: { title: 'Hot', line: 'Bring on the mirchi' },
};

const SKILL_COPY: Record<Skill, { title: string; line: string }> = {
  easy: { title: 'Keep it simple', line: 'Quick dishes with few steps' },
  comfortable: { title: 'I cook most days', line: 'Regular home dishes' },
  expert: { title: 'I love to cook', line: 'Anything, including the fiddly ones' },
};

/**
 * Account setup: one question per screen, then a review you can edit row by
 * row. Shown after a new account is made (or a first email-code sign-in), and
 * again from Profile as "Edit profile", which opens on the review.
 */
export function SetupScreen({ edit = false, initialStep }: { edit?: boolean; initialStep?: SetupStep }) {
  const { user } = useAuth();
  const { profile, loading, save } = useProfile();
  const { back, settings, setSettings, draft, setDraft } = useApp();
  const { notify } = useFeedback();
  const { t } = useT();
  const [shakeX, shake] = useShake();

  const seed = useMemo(
    () => ({
      name: user?.email ? displayName(user.email) : undefined,
      city: settings.area?.city,
      region: settings.area?.region,
      language: settings.lang ?? 'en',
    }),
    // The seed is read once, when the form is first filled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [form, setForm] = useState<ProfileDraft | null>(() => (profile ? draftFromProfile(profile, seed) : null));
  // The profile may still be loading on arrival: fill the form once it lands.
  useEffect(() => {
    if (form) return;
    if (profile) setForm(draftFromProfile(profile, seed));
    else if (!loading) setForm(newProfileDraft(seed));
  }, [profile, loading, form, seed]);

  const [step, setStep] = useState<number>(() =>
    edit ? SETUP_STEPS.indexOf(initialStep ?? 'review') : SETUP_STEPS.indexOf(initialStep ?? 'about'),
  );
  // Opened at one question from the review: go back to the review when done.
  const [editing, setEditing] = useState(edit && !!initialStep && initialStep !== 'review');
  const [touched, setTouched] = useState<Record<number, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const dir = useRef(1);

  // Ingredient names, for the avoid list and the review.
  const [ingredients, setIngredients] = useState<IngredientInfo[]>([]);
  useEffect(() => {
    let alive = true;
    api
      .ingredients()
      .then((rows) => alive && setIngredients(rows))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const nameOf = (id: string) => ingredients.find((i) => i.id === id)?.name ?? titleCase(id.replace(/_/g, ' '));

  const q = SETUP_STEPS[step];
  const isReview = q === 'review';
  const errors = useMemo(() => (form ? validateProfile(form) : {}), [form]);
  const shown = isReview ? errors : touched[step] ? setupStepErrors(errors, q) : {};

  const enter = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    enter.setValue(0);
    Animated.timing(enter, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE,
    }).start();
  }, [step, enter]);

  const moveTo = (next: number) => {
    dir.current = next >= step ? 1 : -1;
    setStep(next);
  };
  const toReview = () => {
    setEditing(false);
    moveTo(SETUP_STEPS.length - 1);
  };

  const goBack = () => {
    if (editing && !isReview) toReview();
    else if (step > 0 && !(edit && isReview)) moveTo(step - 1);
    else back();
  };
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goBackRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  if (!form) {
    return (
      <Screen testID="screen-setup">
        <MascotSays text="Getting your profile…" mood="think" />
      </Screen>
    );
  }

  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));
  const toggleIn = <T,>(list: T[], value: T) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const next = () => {
    if (hasErrors(setupStepErrors(errors, q))) {
      setTouched((t) => ({ ...t, [step]: true }));
      shake();
      return;
    }
    if (editing) toReview();
    else moveTo(step + 1);
  };

  const editStep = (target: SetupStep) => {
    setEditing(true);
    moveTo(SETUP_STEPS.indexOf(target));
  };

  const finish = async () => {
    if (hasErrors(errors)) {
      const at = SETUP_STEPS.indexOf(firstSetupStepWithError(errors) ?? 'about');
      setTouched((t) => ({ ...t, [at]: true }));
      setEditing(true);
      moveTo(at);
      shake();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await save(toProfileInput(form));
      if ((settings.lang ?? 'en') !== saved.language) setSettings({ ...settings, lang: saved.language });
      // The next plan starts from the profile; a saved length of plan is kept.
      const fromProfile = planInputFromProfile(saved);
      setDraft(draft ? { ...fromProfile, duration_days: draft.duration_days } : fromProfile);
      notify(
        edit
          ? 'Profile saved'
          : `All set, ${saved.full_name?.split(' ')[0] ?? 'friend'}. Your next plan starts from this`,
        'success',
      );
      back();
    } catch (e) {
      setError(e);
      shake();
    } finally {
      setSaving(false);
    }
  };

  /* --------------------------- what Tiffin Buddy says --------------------------- */

  const says = ((): { text: string; sub?: string; mood: Mood } => {
    switch (q) {
      case 'about':
        return {
          text: edit ? 'About you' : 'Welcome! Let us set up your kitchen',
          sub: 'A few quick questions, once. Every plan after this starts from your answers.',
          mood: shown.fullName || shown.city || shown.phone ? 'oops' : 'wave',
        };
      case 'household':
        return { text: 'Who eats at your table?', sub: 'Children get smaller portions.', mood: 'happy' };
      case 'diet':
        return {
          text: 'How does your home eat?',
          sub: 'Pick all that apply. Every dish will suit at least one.',
          mood: shown.diets ? 'oops' : 'eating',
        };
      case 'avoid':
        return {
          text: 'Anything to leave out?',
          sub: 'We keep these ingredients out of your plans. Always check packet labels too.',
          mood: 'think',
        };
      case 'kitchen':
        return {
          text: 'What do you cook with?',
          sub: 'Only dishes you can make with these.',
          mood: shown.appliances ? 'oops' : 'cooking',
        };
      case 'tastes':
        return {
          text: 'What do you like to eat?',
          sub: 'Leave cuisines empty for a bit of everything.',
          mood: 'eating',
        };
      case 'goal':
        return { text: 'What matters most right now?', sub: 'You can change this for any plan.', mood: 'healthy' };
      case 'routine':
        return {
          text: 'Your usual week',
          sub: 'The meals you plan and roughly what you spend.',
          mood: shown.slots || shown.budget ? 'oops' : 'saving',
        };
      default:
        return hasErrors(errors)
          ? { text: 'A couple of things to fix', sub: 'Tap a red row to fix it.', mood: 'oops' }
          : { text: edit ? 'Your profile' : 'Looks good?', sub: 'Tap any row to change it.', mood: 'planning' };
    }
  })();

  /* ------------------------------- footer -------------------------------- */

  const footer = (
    <View style={{ gap: space.xs }}>
      {isReview ? (
        <PrimaryButton
          title={edit ? 'Save profile' : 'Finish setup'}
          loadingTitle="Saving…"
          loading={saving}
          onPress={() => void finish()}
          testID="setup-save"
        />
      ) : (
        <PrimaryButton title={editing ? 'Done' : 'Next'} onPress={next} testID="setup-next" />
      )}
      {!edit && step === 0 ? (
        <TextLink title="Finish later" onPress={back} color={colors.inkSoft} testID="setup-later" />
      ) : null}
    </View>
  );

  /* ------------------------------- screen -------------------------------- */

  return (
    <Screen footer={footer} focus testID="screen-setup">
      <View style={styles.top}>
        <View style={{ marginLeft: -10 }}>
          <IconButton
            onPress={goBack}
            label={step === 0 || (edit && isReview) ? 'Go back' : 'Previous question'}
            testID="back"
          >
            <ArrowLeft size={iconSize.md} color={colors.ink} weight="bold" />
          </IconButton>
        </View>
        <ProgressBar value={isReview ? 100 : ((step + 1) / (ASKED + 1)) * 100} style={styles.progress} />
        <Text style={styles.count} accessibilityLabel={isReview ? 'Review' : `Question ${step + 1} of ${ASKED}`}>
          {isReview ? 'Review' : `${step + 1}/${ASKED}`}
        </Text>
      </View>

      <Animated.View
        style={{
          opacity: enter,
          transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [dir.current * 24, 0] }) }],
        }}
      >
        <MascotSays text={says.text} sub={says.sub} mood={says.mood} style={styles.says} testID={`setup-${q}`} />

        {error ? <ErrorNote error={error} context="generic" /> : null}

        <Animated.View style={{ transform: [{ translateX: shakeX }] }}>
          {q === 'about' ? (
            <AboutStep form={form} set={set} shown={shown} touch={() => setTouched((t) => ({ ...t, [step]: true }))} />
          ) : null}

          {q === 'household' ? (
            <>
              <View style={styles.counterCard}>
                <View style={styles.counterRow}>
                  <View>
                    <Text style={styles.counterLabel}>Adults</Text>
                    <Text style={styles.counterHint}>13 years and up</Text>
                  </View>
                  <Stepper
                    value={form.adults}
                    onChange={(n) => set('adults', n)}
                    min={LIMITS.adultsMin}
                    max={LIMITS.adultsMax}
                    label="adults"
                  />
                </View>
                <View style={styles.counterRule} />
                <View style={styles.counterRow}>
                  <View>
                    <Text style={styles.counterLabel}>Children</Text>
                    <Text style={styles.counterHint}>Smaller portions</Text>
                  </View>
                  <Stepper
                    value={form.children}
                    onChange={(n) => set('children', n)}
                    min={LIMITS.childrenMin}
                    max={LIMITS.childrenMax}
                    label="children"
                  />
                </View>
              </View>
              {shown.people ? <InlineError message={shown.people} /> : null}
            </>
          ) : null}

          {q === 'diet' ? (
            <>
              {DIETS.map((d) => (
                <OptionRow
                  key={d}
                  multi
                  icon={DIET_ICON[d]}
                  title={DIET_SHORT[d]}
                  line={t(`diet.${d}.line` as Key)}
                  on={form.diets.includes(d)}
                  onPress={() => set('diets', toggleIn(form.diets, d))}
                  testID={`setup-diet-${d}`}
                />
              ))}
              {shown.diets ? <InlineError message={shown.diets} /> : null}
            </>
          ) : null}

          {q === 'avoid' ? <AvoidStep form={form} set={set} ingredients={ingredients} nameOf={nameOf} /> : null}

          {q === 'kitchen' ? (
            <>
              <View style={styles.chipWrap}>
                {APPLIANCES.map((a) => (
                  <Chip
                    key={a}
                    label={t(`appliance.${a}` as Key)}
                    active={form.appliances.includes(a)}
                    onPress={() => set('appliances', toggleIn(form.appliances, a))}
                    testID={`setup-appliance-${a}`}
                  />
                ))}
              </View>
              {shown.appliances ? <InlineError message={shown.appliances} /> : null}
            </>
          ) : null}

          {q === 'tastes' ? (
            <>
              <Text style={styles.groupLabel}>Cuisines you enjoy</Text>
              <View style={styles.chipWrap}>
                {CUISINES.map((c) => (
                  <Chip
                    key={c}
                    label={CUISINE_LABEL[c]}
                    active={form.cuisines.includes(c)}
                    onPress={() => set('cuisines', toggleIn<Cuisine>(form.cuisines, c))}
                    testID={`setup-cuisine-${c}`}
                  />
                ))}
              </View>
              <Text style={[styles.groupLabel, { marginTop: space.lg }]}>How spicy?</Text>
              {SPICE_LEVELS.map((s) => (
                <OptionRow
                  key={s}
                  icon={
                    <Pepper
                      size={22}
                      color={colors.red}
                      weight={s === 'mild' ? 'regular' : s === 'medium' ? 'duotone' : 'fill'}
                    />
                  }
                  title={SPICE_COPY[s].title}
                  line={SPICE_COPY[s].line}
                  on={form.spice === s}
                  onPress={() => set('spice', s)}
                  testID={`setup-spice-${s}`}
                />
              ))}
              <Text style={[styles.groupLabel, { marginTop: space.lg }]}>In the kitchen, you</Text>
              {SKILLS.map((s) => (
                <OptionRow
                  key={s}
                  icon={<ChefHat size={22} color={colors.red} weight="duotone" />}
                  title={SKILL_COPY[s].title}
                  line={SKILL_COPY[s].line}
                  on={form.skill === s}
                  onPress={() => set('skill', s)}
                  testID={`setup-skill-${s}`}
                />
              ))}
            </>
          ) : null}

          {q === 'goal'
            ? GOALS.map((g) => (
                <OptionRow
                  key={g}
                  icon={GOAL_ICON[g]}
                  title={GOAL_LABEL[g]}
                  line={t(`goal.${g}.line` as Key)}
                  on={form.goal === g}
                  onPress={() => set('goal', g)}
                  testID={`setup-goal-${g}`}
                />
              ))
            : null}

          {q === 'routine' ? (
            <>
              <Text style={styles.groupLabel}>Meals you plan</Text>
              <View style={styles.chipWrap}>
                {SLOTS.map((s) => (
                  <Chip
                    key={s}
                    label={SLOT_LABEL[s]}
                    active={form.slots.includes(s)}
                    onPress={() => set('slots', toggleIn(form.slots, s))}
                    testID={`setup-slot-${s}`}
                  />
                ))}
              </View>
              {shown.slots ? <InlineError message={shown.slots} /> : null}

              <Text style={[styles.groupLabel, { marginTop: space.lg }]}>Usual budget for a week</Text>
              <View style={[styles.amountRow, !!shown.budget && { borderColor: colors.red }]}>
                <Text style={styles.amountRupee}>₹</Text>
                <TextInput
                  value={form.budget}
                  onChangeText={(v: string) => set('budget', v.replace(/[^\d]/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  accessibilityLabel="Usual weekly budget in rupees"
                  style={styles.amountInput}
                  placeholder="Optional"
                  placeholderTextColor={colors.inkFaint}
                  maxLength={6}
                  testID="setup-budget"
                />
                <Text style={styles.amountFor}>a week</Text>
              </View>
              {shown.budget ? <InlineError message={shown.budget} /> : null}
              <View style={[styles.chipWrap, { marginTop: space.md }]}>
                {QUICK_BUDGETS.map((amount) => (
                  <Chip
                    key={amount}
                    label={rupees(amount)}
                    active={parseRupees(form.budget) === amount}
                    onPress={() => set('budget', String(amount))}
                  />
                ))}
              </View>
            </>
          ) : null}

          {isReview ? (
            <View>
              <FieldRow
                icon={<User size={22} color={colors.red} />}
                label="Name"
                value={form.fullName.trim() || 'Not set'}
                trailing="edit"
                onPress={() => editStep('about')}
                error={errors.fullName}
                testID="review-name"
              />
              <FieldRow
                icon={<Phone size={22} color={colors.red} />}
                label="Phone"
                value={form.phone.trim() || 'Not added'}
                trailing="edit"
                onPress={() => editStep('about')}
                error={errors.phone}
              />
              <FieldRow
                icon={<MapPin size={22} color={colors.red} />}
                label="City"
                value={[form.city.trim(), form.region.trim()].filter(Boolean).join(', ') || 'Not set'}
                trailing="edit"
                onPress={() => editStep('about')}
                error={errors.city}
              />
              <FieldRow
                icon={<Translate size={22} color={colors.red} />}
                label="Language"
                value={form.language === 'hi' ? 'हिंदी' : 'English'}
                trailing="edit"
                onPress={() => editStep('about')}
              />
              <FieldRow
                icon={<Users size={22} color={colors.red} />}
                label="Household"
                value={peopleLabel(form.adults, form.children)}
                trailing="edit"
                onPress={() => editStep('household')}
                error={errors.people}
              />
              <FieldRow
                icon={<Leaf size={22} color={colors.leaf} />}
                label="Diet"
                value={form.diets.length ? dietsLabel(form.diets) : 'None picked'}
                trailing="edit"
                onPress={() => editStep('diet')}
                error={errors.diets}
              />
              <FieldRow
                icon={<Prohibit size={22} color={colors.red} />}
                label="Leave out"
                value={summariseAvoid(form, nameOf)}
                trailing="edit"
                onPress={() => editStep('avoid')}
              />
              <FieldRow
                icon={<CookingPot size={22} color={colors.red} />}
                label="Kitchen"
                value={
                  form.appliances.length
                    ? `${form.appliances.length} ${form.appliances.length === 1 ? 'item' : 'items'}`
                    : 'None picked'
                }
                trailing="edit"
                onPress={() => editStep('kitchen')}
                error={errors.appliances}
              />
              <FieldRow
                icon={<Pepper size={22} color={colors.red} />}
                label="Tastes"
                value={`${SPICE_COPY[form.spice].title}${form.cuisines.length ? `, ${form.cuisines.length} ${form.cuisines.length === 1 ? 'cuisine' : 'cuisines'}` : ''}`}
                trailing="edit"
                onPress={() => editStep('tastes')}
              />
              <FieldRow
                icon={<Target size={22} color={colors.red} />}
                label="Goal"
                value={GOAL_LABEL[form.goal]}
                trailing="edit"
                onPress={() => editStep('goal')}
              />
              <FieldRow
                icon={<ForkKnife size={22} color={colors.red} />}
                label="Meals"
                value={
                  form.slots.length
                    ? SLOTS.filter((s) => form.slots.includes(s))
                        .map((s) => SLOT_LABEL[s])
                        .join(', ')
                    : 'None picked'
                }
                trailing="edit"
                onPress={() => editStep('routine')}
                error={errors.slots}
              />
              <FieldRow
                icon={<Wallet size={22} color={colors.red} />}
                label="Weekly budget"
                value={parseRupees(form.budget) > 0 ? rupees(parseRupees(form.budget)) : 'Ask each time'}
                trailing="edit"
                onPress={() => editStep('routine')}
                error={errors.budget}
              />
              <Banner
                tone="info"
                style={{ marginTop: space.lg }}
                message="Prices are Ranchi mandi rates for now. You can set what you pay in Pantry."
              />
            </View>
          ) : null}
        </Animated.View>
      </Animated.View>
    </Screen>
  );
}

/** "Peanuts, Milk and dairy, Karela" in a few words for the review row. */
function summariseAvoid(form: ProfileDraft, nameOf: (id: string) => string): string {
  const all = [...form.allergies, ...form.dislikes];
  if (all.length === 0) return 'Nothing';
  const groups = ALLERGY_GROUPS.filter((g) => groupOn(form.allergies, g.ids)).map((g) => g.label);
  const loose = [...looseIds(form.allergies), ...form.dislikes].map(nameOf);
  const names = [...groups, ...loose];
  return names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ');
}

function AboutStep({
  form,
  set,
  shown,
  touch,
}: {
  form: ProfileDraft;
  set: <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => void;
  shown: Partial<Record<string, string>>;
  touch: () => void;
}) {
  const { notify } = useFeedback();
  const [locating, setLocating] = useState(false);
  const locate = async () => {
    setLocating(true);
    const result = await detectArea(true);
    setLocating(false);
    if (result.ok) {
      set('city', result.area.city);
      set('region', result.area.region ?? '');
    } else {
      notify(
        result.reason === 'denied'
          ? 'Location is off for Tiffin Logic. Type your city instead.'
          : result.reason === 'unsupported'
            ? 'Type your city here, or use your location from the phone app.'
            : 'Could not find your area just now. Type your city instead.',
        'info',
      );
    }
  };

  return (
    <>
      <Field
        label="Your name"
        value={form.fullName}
        onChange={(v) => set('fullName', v)}
        onBlur={touch}
        placeholder="For example, Priya Sharma"
        textContentType="name"
        autoComplete="name"
        autoCapitalize="words"
        returnKeyType="next"
        error={shown.fullName}
        leading={<User size={20} color={colors.inkSoft} />}
        maxLength={80}
        testID="setup-name"
      />
      <Field
        label="Phone (optional)"
        value={form.phone}
        onChange={(v) => set('phone', v.replace(/[^\d+ -]/g, ''))}
        onBlur={touch}
        placeholder="+91 98765 43210"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        autoComplete="tel"
        hint="Only for your account. We never share it."
        error={shown.phone}
        leading={<Phone size={20} color={colors.inkSoft} />}
        maxLength={20}
        testID="setup-phone"
      />
      <Field
        label="City"
        value={form.city}
        onChange={(v) => set('city', v)}
        onBlur={touch}
        placeholder="For example, Ranchi"
        textContentType="addressCity"
        autoCapitalize="words"
        error={shown.city}
        leading={<MapPin size={20} color={colors.inkSoft} />}
        maxLength={60}
        testID="setup-city"
      />
      {Platform.OS !== 'web' ? (
        <TextLink
          title={locating ? 'Finding you…' : 'Use my location'}
          onPress={() => void locate()}
          testID="setup-locate"
        />
      ) : null}
      <Text style={[styles.groupLabel, { marginTop: space.lg }]}>Language</Text>
      <View style={styles.chipWrap}>
        <Chip
          label="English"
          active={form.language === 'en'}
          onPress={() => set('language', 'en')}
          testID="setup-lang-en"
        />
        <Chip
          label="हिंदी"
          active={form.language === 'hi'}
          onPress={() => set('language', 'hi')}
          testID="setup-lang-hi"
        />
      </View>
    </>
  );
}

function AvoidStep({
  form,
  set,
  ingredients,
  nameOf,
}: {
  form: ProfileDraft;
  set: <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) => void;
  ingredients: IngredientInfo[];
  nameOf: (id: string) => string;
}) {
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<'allergies' | 'dislikes'>('dislikes');
  const matches = searchIngredients(ingredients, query, 6);
  const loose = looseIds(form.allergies);

  const add = (id: string) => {
    if (target === 'allergies')
      set(
        'allergies',
        toggleId(
          form.allergies.filter((x) => x !== id),
          id,
        ),
      );
    else set('dislikes', form.dislikes.includes(id) ? form.dislikes : [...form.dislikes, id]);
    setQuery('');
  };

  return (
    <>
      <Text style={styles.groupLabel}>Allergies</Text>
      <View style={styles.chipWrap}>
        {ALLERGY_GROUPS.map((g) => (
          <Chip
            key={g.key}
            label={g.label}
            active={groupOn(form.allergies, g.ids)}
            onPress={() => set('allergies', toggleGroup(form.allergies, g.ids))}
            testID={`setup-allergy-${g.key}`}
          />
        ))}
      </View>
      {loose.length ? (
        <View style={styles.chipWrap}>
          {loose.map((id) => (
            <RemovableChip
              key={id}
              label={nameOf(id)}
              tone="red"
              onRemove={() =>
                set(
                  'allergies',
                  form.allergies.filter((x) => x !== id),
                )
              }
            />
          ))}
        </View>
      ) : null}

      <Text style={[styles.groupLabel, { marginTop: space.lg }]}>Ingredients you would rather skip</Text>
      {form.dislikes.length ? (
        <View style={styles.chipWrap}>
          {form.dislikes.map((id) => (
            <RemovableChip
              key={id}
              label={nameOf(id)}
              onRemove={() =>
                set(
                  'dislikes',
                  form.dislikes.filter((x) => x !== id),
                )
              }
            />
          ))}
        </View>
      ) : (
        <Text style={styles.muted}>None yet. Search below to add one.</Text>
      )}

      <View style={[styles.chipWrap, { marginTop: space.md }]}>
        <Chip label="Add as dislike" active={target === 'dislikes'} onPress={() => setTarget('dislikes')} />
        <Chip label="Add as allergy" active={target === 'allergies'} onPress={() => setTarget('allergies')} />
      </View>
      <Field
        value={query}
        onChange={setQuery}
        placeholder={ingredients.length ? 'Search, for example karela or baingan' : 'Loading ingredients…'}
        editable={ingredients.length > 0}
        accessibilityLabel="Search ingredients"
        leading={<MagnifyingGlass size={20} color={colors.inkSoft} />}
        maxLength={40}
        testID="setup-avoid-search"
      />
      {matches.length ? (
        <View style={styles.results}>
          {matches.map((m) => {
            const already = form.allergies.includes(m.id) || form.dislikes.includes(m.id);
            return (
              <Tap
                key={m.id}
                onPress={() => add(m.id)}
                disabled={already}
                style={styles.result}
                accessibilityLabel={`Leave out ${m.name}`}
                testID={`setup-avoid-${m.id}`}
              >
                <Text style={styles.resultName}>{m.name}</Text>
                <Text style={styles.resultHindi}>{m.hindi_name}</Text>
                {already ? <Check size={16} color={colors.tealDark} weight="bold" /> : null}
              </Tap>
            );
          })}
        </View>
      ) : query.trim() && ingredients.length ? (
        <Text style={styles.muted}>No ingredient called "{query.trim()}" in our list.</Text>
      ) : null}
    </>
  );
}

function RemovableChip({ label, onRemove, tone }: { label: string; onRemove: () => void; tone?: 'red' }) {
  return (
    <Tap
      onPress={onRemove}
      style={[styles.removable, tone === 'red' && styles.removableRed]}
      accessibilityLabel={`Remove ${label}`}
      scaleTo={0.92}
    >
      <Text style={styles.removableText}>{label}</Text>
      <X size={13} color={colors.ink} weight="bold" />
    </Tap>
  );
}

/** One answer with an icon and a line of help. `multi`: a checkbox instead of a radio. */
function OptionRow({
  icon,
  title,
  line,
  on,
  onPress,
  testID,
  multi,
}: {
  icon: React.ReactNode;
  title: string;
  line: string;
  on: boolean;
  onPress: () => void;
  testID?: string;
  multi?: boolean;
}) {
  return (
    <Tap
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={{ selected: on, checked: on }}
      accessibilityLabel={`${title}. ${line}`}
      style={[styles.option, on && styles.optionOn]}
      testID={testID}
    >
      <View style={[styles.optionIcon, on && { backgroundColor: colors.white }]}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionLine}>{line}</Text>
      </View>
      <View style={[multi ? styles.box : styles.radio, on && styles.radioOn]}>
        {on ? <Check size={13} color={colors.white} weight="bold" /> : null}
      </View>
    </Tap>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  progress: { flex: 1 },
  count: {
    fontFamily: font.bodyBold,
    fontSize: 14,
    color: colors.inkSoft,
    minWidth: 44,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  says: { marginBottom: space.lg },

  groupLabel: { fontFamily: font.bodySemi, fontSize: 15, color: colors.ink, marginBottom: space.sm },
  muted: { ...type.caption, color: colors.inkSoft, marginBottom: space.sm },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap' },

  counterCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    paddingHorizontal: space.lg,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.lg,
  },
  counterRule: { height: 1, backgroundColor: colors.lineSoft },
  counterLabel: { fontFamily: font.bodySemi, fontSize: 17, color: colors.ink },
  counterHint: { ...type.caption },

  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.lineSoft,
    backgroundColor: colors.surface,
    marginBottom: space.sm,
  },
  optionOn: { borderColor: colors.teal, backgroundColor: colors.tealMist },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.paperWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTitle: { fontFamily: font.bodyBold, fontSize: 15.5, color: colors.ink },
  optionLine: { ...type.caption, color: colors.inkSoft },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.8,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  radioOn: { backgroundColor: colors.teal, borderColor: colors.teal },

  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    minHeight: 64,
    backgroundColor: colors.paperWarm,
  },
  amountRupee: { fontFamily: font.bodyBold, fontSize: 26, color: colors.red, marginRight: 6 },
  amountInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.bodyBold,
    fontSize: 28,
    color: colors.ink,
    paddingVertical: 8,
    fontVariant: ['tabular-nums'],
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  amountFor: { fontFamily: font.bodyMedium, fontSize: 14, color: colors.inkFaint },

  results: {
    marginTop: -space.sm,
    marginBottom: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    backgroundColor: colors.surface,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    minHeight: 46,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  resultName: { fontFamily: font.bodySemi, fontSize: 15, color: colors.ink },
  resultHindi: { flex: 1, ...type.caption, color: colors.inkSoft },

  removable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.tealSoft,
    marginRight: space.sm,
    marginBottom: space.sm,
  },
  removableRed: { backgroundColor: colors.redMist },
  removableText: { fontFamily: font.bodySemi, fontSize: 14, color: colors.ink },
});
