import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api, type RecipeSummary, type Slot } from '../../api';
import { useApp, useBusy, useFeedback } from '../../providers';
import { BowlPhoto, Chip, Empty, ErrorNote, FadeIn, Screen, SkeletonRows, Tap, Title, TopBar, WavyRule } from '../../components';
import { dishPhoto, Barbell, Clock, ShieldCheck } from '../../constants';
import { SLOT_LABEL, dietsAllow, dietsOf, rupees } from '../../utils';
import { friendly } from '../../logic';
import { colors, font, radius, space, type } from '../../theme';

type Sort = 'cheap' | 'protein' | 'quick';

/**
 * Swap one meal. The list is filtered server-side by slot + diet, so nothing
 * unsafe is ever offered (Jain, vegan, allergens) — the app never guesses.
 */
export function SwapScreen({ day, slot }: { day: number; slot: Slot }) {
  const { plan, setPlan, back } = useApp();
  const { notify } = useFeedback();
  const [recipes, setRecipes] = useState<RecipeSummary[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [swapError, setSwapError] = useState<unknown>(null);
  const [swapping, setSwapping] = useState<string | null>(null);
  useBusy(!!swapping, 'Swapping the dish and re-costing your week…');
  const [sort, setSort] = useState<Sort>('cheap');
  const [attempt, setAttempt] = useState(0);

  const current = plan?.meals.find((m) => m.day === day && m.slot === slot);
  const currentPerPerson = current ? current.cost_inr / Math.max(1, current.servings) : 0;

  useEffect(() => {
    if (!plan) return;
    let alive = true;
    setLoadError(null);
    setRecipes(null);
    api
      .recipes({ slot })
      .then((list) => {
        if (!alive) return;
        // Same rule the server enforces on swap: fits one of the table's diets, and the kitchen.
        const owned = new Set(plan.input.appliances);
        const diets = dietsOf(plan.input);
        setRecipes(list.filter((r) => dietsAllow(diets, r.diet) && r.appliances.every((a) => owned.has(a))));
      })
      .catch((e) => alive && setLoadError(e));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, slot, plan?.id, attempt]);

  const sorted = useMemo(() => {
    const list = (recipes ?? []).filter((r) => r.id !== current?.recipe_id);
    const by: Record<Sort, (a: RecipeSummary, b: RecipeSummary) => number> = {
      cheap: (a, b) => a.cost_per_person_inr - b.cost_per_person_inr,
      protein: (a, b) => b.nutrition_per_serving.protein_g - a.nutrition_per_serving.protein_g,
      quick: (a, b) => a.time_min - b.time_min,
    };
    return [...list].sort(by[sort]);
  }, [recipes, sort, current?.recipe_id]);

  if (!plan) return null;

  const pick = async (recipe: RecipeSummary) => {
    if (swapping) return;
    setSwapping(recipe.id);
    setSwapError(null);
    const before = Math.round(plan.budget.total_eaten_cost_inr);
    try {
      const updated = await api.swapMeal(plan.id, day, slot, recipe.id);
      setPlan(updated);
      const after = Math.round(updated.budget.total_eaten_cost_inr);
      notify(after === before ? `Swapped to ${recipe.name}` : `Swapped. Your week is now ${rupees(after)} (was ${rupees(before)})`, 'success');
      back();
    } catch (e) {
      setSwapError(e);
      setSwapping(null);
      notify(friendly(e, 'swap').title, 'error');
    }
  };

  return (
    <Screen testID="screen-swap">
      <TopBar onBack={back} />
      <Title sub={`Day ${day}. Pick anything below and the whole plan is re-costed for you.`}>Swap {SLOT_LABEL[slot].toLowerCase()}</Title>

      {current ? (
        <View style={styles.now}>
          <BowlPhoto source={dishPhoto({ id: current.recipe_id, name: current.recipe_name })} size={46} />
          <View style={{ flex: 1 }}>
            <Text style={styles.nowLabel}>Now on your plate</Text>
            <Text style={styles.nowName} numberOfLines={1}>
              {current.recipe_name}
            </Text>
          </View>
          <Text style={styles.nowCost}>{rupees(currentPerPerson)}</Text>
        </View>
      ) : null}

      <View style={styles.safe}>
        <ShieldCheck size={16} color={colors.tealDark} weight="fill" />
        <Text style={styles.safeText}>Only dishes that suit your diet and your kitchen</Text>
      </View>

      <View style={styles.sorts}>
        <Chip label="Cheapest" active={sort === 'cheap'} onPress={() => setSort('cheap')} />
        <Chip label="Most protein" active={sort === 'protein'} onPress={() => setSort('protein')} />
        <Chip label="Quickest" active={sort === 'quick'} onPress={() => setSort('quick')} />
      </View>

      {swapError ? <ErrorNote error={swapError} context="swap" /> : null}
      {loadError ? <ErrorNote error={loadError} context="swap" onRetry={() => setAttempt((a) => a + 1)} /> : null}
      {!recipes && !loadError ? <SkeletonRows label="Finding tasty options…" /> : null}

      {sorted.map((recipe, i) => {
        const diff = Math.round(recipe.cost_per_person_inr - currentPerPerson);
        const busy = swapping === recipe.id;
        return (
          <FadeIn key={recipe.id} delay={Math.min(i, 8) * 30}>
            <Tap
              onPress={() => void pick(recipe)}
              disabled={!!swapping}
              scaleTo={0.98}
              accessibilityLabel={`Choose ${recipe.name}, ${rupees(recipe.cost_per_person_inr)} a serving`}
              accessibilityState={{ busy }}
              style={[styles.row, !!swapping && !busy && { opacity: 0.45 }]}
              testID={`swap-option-${i}`}
            >
              <BowlPhoto source={dishPhoto(recipe)} size={56} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={2}>
                  {recipe.name}
                </Text>
                <View style={styles.metaRow}>
                  <Text style={styles.cost}>{rupees(recipe.cost_per_person_inr)}/serving</Text>
                  {diff !== 0 ? (
                    <View style={[styles.diff, { backgroundColor: diff < 0 ? colors.tealSoft : colors.amberMist }]}>
                      <Text style={styles.diffText}>{diff < 0 ? `${rupees(-diff)} less` : `${rupees(diff)} more`}</Text>
                    </View>
                  ) : null}
                  <View style={styles.meta}>
                    <Clock size={13} color={colors.inkSoft} weight="bold" />
                    <Text style={styles.metaText}>{recipe.time_min} min</Text>
                  </View>
                  <View style={styles.meta}>
                    <Barbell size={13} color={colors.inkSoft} weight="bold" />
                    <Text style={styles.metaText}>{Math.round(recipe.nutrition_per_serving.protein_g)} g</Text>
                  </View>
                </View>
              </View>
              <View style={styles.pickPill}>
                <Text style={styles.pickText}>Pick</Text>
              </View>
            </Tap>
            <WavyRule color={colors.lineSoft} strokeWidth={1.2} />
          </FadeIn>
        );
      })}

      {recipes && sorted.length === 0 ? (
        <Empty title="Nothing else fits yet" body="No other dish suits this meal with your diet and appliances. Add an appliance in your plan answers to see more." />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  now: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.amberMist, borderRadius: radius.md, padding: space.md },
  nowLabel: { ...type.label, fontSize: 11, color: colors.amberDark },
  nowName: { fontFamily: font.displayBold, fontSize: 16, color: colors.ink },
  nowCost: { ...type.moneySm },

  safe: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md },
  safeText: { fontFamily: font.bodyMedium, fontSize: 13, color: colors.tealDark },
  sorts: { flexDirection: 'row', flexWrap: 'wrap', marginTop: space.md },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm + 2 },
  name: { fontFamily: font.displayBold, fontSize: 16, color: colors.ink, lineHeight: 21 },
  metaRow: { flexDirection: 'row', alignItems: 'center', columnGap: space.md, rowGap: 4, marginTop: 4, flexWrap: 'wrap' },
  cost: { ...type.moneySm, fontSize: 13 },
  diff: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 1 },
  diffText: { fontFamily: font.bodySemi, fontSize: 12, color: colors.ink },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  metaText: { fontFamily: font.body, fontSize: 12.5, color: colors.inkSoft },
  pickPill: { minWidth: 58, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tealSoft, borderRadius: radius.pill, paddingHorizontal: space.md },
  pickText: { fontFamily: font.bodyBold, fontSize: 13.5, color: colors.ink },
});
