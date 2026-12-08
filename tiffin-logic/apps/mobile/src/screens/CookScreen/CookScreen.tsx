import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, type RecipeDetail, type Slot } from '../../api';
import { useApp, useCelebrate, useFeedback } from '../../providers';
import { BowlPhoto, ErrorState, FadeIn, HeroSwoosh, Sparkle, IconButton, Loading, Mascot, PrimaryButton, ProgressBar, SecondaryButton, Sheet, TextLink } from '../../components';
import { dishPhoto, ArrowLeft, ArrowRight, Check, ListChecks, Trophy, X } from '../../constants';
import { gramsWeight } from '../../utils';
import { colors, font, radius, space, type } from '../../theme';
import { useLayout } from '../../hooks';

/**
 * 04b · Cook mode — one step at a time, big type, hands-free friendly.
 * Finishing marks the meal cooked in your week, so the journey moves on.
 */
export function CookScreen({ recipeId, servings, day, slot }: { recipeId: string; servings: number; day?: number; slot?: Slot }) {
  const { contentMax } = useLayout();
  const { back, markCooked, popTo } = useCook();
  const { notify } = useFeedback();
  const celebrate = useCelebrate();
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [showIngredients, setShowIngredients] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(null);
    api
      .recipe(recipeId)
      .then((r) => alive && setRecipe(r))
      .catch((e) => alive && setError(e));
    return () => {
      alive = false;
    };
  }, [recipeId, attempt]);

  if (error) {
    return (
      <View style={styles.root}>
        <ErrorState error={error} context="recipe" onRetry={() => setAttempt((a) => a + 1)} onBack={back} />
      </View>
    );
  }
  if (!recipe) {
    return (
      <View style={[styles.root, { justifyContent: 'center' }]}>
        <Loading label="Getting your kitchen ready…" />
      </View>
    );
  }

  const total = recipe.steps.length;
  const last = step === total - 1;

  const finish = () => {
    if (day !== undefined && slot !== undefined) markCooked({ day, slot }, true);
    setDone(true);
    celebrate();
    notify('Marked as cooked in your week', 'success');
  };

  if (done) {
    return (
      <View style={styles.root} testID="screen-cook-done">
        <View style={[styles.doneInner, { maxWidth: contentMax - 80 }]}>
          <View style={styles.doneArt}>
            <HeroSwoosh color={colors.tealSoft} style={{ top: 0, left: -30, right: -30, bottom: 0 }} />
            <BowlPhoto source={dishPhoto({ id: recipe.id, name: recipe.name })} size={150} />
            <View style={styles.trophy}>
              <Trophy size={26} color={colors.white} weight="fill" />
            </View>
            <Mascot mood="eating" size={78} style={{ position: 'absolute', left: 18, bottom: -6 }} testID="cook-done-mascot" />
            <Sparkle size={30} style={{ position: 'absolute', right: 50, top: 6 }} />
          </View>
          <FadeIn>
            <Text style={styles.doneTitle} accessibilityRole="header">
              Enjoy your meal!
            </Text>
            <Text style={styles.doneSub}>{recipe.name} is done. One more home-cooked meal, on budget.</Text>
          </FadeIn>
          <View style={{ gap: space.sm, marginTop: space.xxl, alignSelf: 'stretch' }}>
            <PrimaryButton title="Back to my week" onPress={() => popTo('week')} testID="cook-back-week" />
            <SecondaryButton title="See the recipe again" onPress={back} tone="ink" />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root} testID="screen-cook">
      <View style={[styles.inner, { maxWidth: contentMax }]}>
        <View style={styles.head}>
          <IconButton onPress={back} label="Stop cooking" tone="outline" size={40}>
            <X size={18} color={colors.ink} weight="bold" />
          </IconButton>
          <View style={{ flex: 1 }}>
            <Text style={styles.dish} numberOfLines={1}>
              {recipe.name}
            </Text>
            <Text style={styles.stepCount}>
              Step {step + 1} of {total}
            </Text>
          </View>
          <IconButton onPress={() => setShowIngredients(true)} label="Show ingredients" tone="soft" size={40}>
            <ListChecks size={20} color={colors.tealDark} weight="bold" />
          </IconButton>
        </View>
        <ProgressBar value={((step + 1) / total) * 100} color={colors.red} />

        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <FadeIn key={step} from={16}>
            <View style={styles.bigNum}>
              <Text style={styles.bigNumText}>{step + 1}</Text>
            </View>
            <Text style={styles.stepText} accessibilityLiveRegion="polite">
              {recipe.steps[step]}
            </Text>
          </FadeIn>
          {step === 0 && recipe.prep_ahead ? <Text style={styles.tip}>Tip: {recipe.prep_ahead[0].toUpperCase()}{recipe.prep_ahead.slice(1)}.</Text> : null}
        </ScrollView>

        <View style={styles.foot}>
          <SecondaryButton
            title="Back"
            onPress={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            tone="ink"
            icon={<ArrowLeft size={18} color={colors.ink} weight="bold" />}
            style={{ flex: 1 }}
          />
          {last ? (
            <PrimaryButton title="Finish" onPress={finish} icon={<Check size={18} color={colors.white} weight="bold" />} style={{ flex: 1.4 }} compact testID="cook-finish" />
          ) : (
            <PrimaryButton title="Next step" onPress={() => setStep((s) => s + 1)} icon={<ArrowRight size={18} color={colors.white} weight="bold" />} style={{ flex: 1.4 }} compact testID="cook-next" />
          )}
        </View>
      </View>

      <Sheet visible={showIngredients} onClose={() => setShowIngredients(false)} title="Ingredients">
        <ScrollView style={{ maxHeight: 360 }}>
          {recipe.ingredient_details.map((ing) => (
            <View key={ing.item} style={styles.ingRow}>
              <Text style={styles.ingName}>{ing.name}</Text>
              <Text style={styles.ingQty}>{gramsWeight(ing.grams * Math.max(1, servings))}</Text>
            </View>
          ))}
        </ScrollView>
        <TextLink title="Back to cooking" onPress={() => setShowIngredients(false)} />
      </Sheet>
    </View>
  );
}

/** Navigation helpers this screen needs, pulled from app state. */
function useCook() {
  const { back, markCooked, dispatch } = useApp();
  return { back, markCooked, popTo: (name: 'week') => dispatch({ type: 'popTo', name }) };
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  inner: { flex: 1, width: '100%', alignSelf: 'center', paddingHorizontal: space.gutter, paddingTop: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  dish: { fontFamily: font.displayBold, fontSize: 17, color: colors.ink },
  stepCount: { ...type.caption, color: colors.inkSoft },
  body: { paddingVertical: space.xxl, flexGrow: 1 },
  bigNum: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.red, alignItems: 'center', justifyContent: 'center', marginBottom: space.xl },
  bigNumText: { fontFamily: font.displayBold, fontSize: 26, color: colors.white },
  stepText: { fontFamily: font.displayBold, fontSize: 26, lineHeight: 36, color: colors.ink },
  tip: { ...type.body, marginTop: space.xl, backgroundColor: colors.amberMist, borderRadius: radius.md, padding: space.md, overflow: 'hidden' },
  foot: { flexDirection: 'row', gap: space.md, paddingVertical: space.lg, alignItems: 'center' },

  ingRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  ingName: { fontFamily: font.bodyMedium, fontSize: 15, color: colors.ink, flex: 1 },
  ingQty: { fontFamily: font.bodyBold, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },

  doneInner: { flex: 1, width: '100%', alignSelf: 'center', paddingHorizontal: space.gutter, justifyContent: 'center', alignItems: 'center' },
  doneArt: { height: 190, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', marginBottom: space.xl },
  trophy: { position: 'absolute', bottom: 8, right: '28%', width: 48, height: 48, borderRadius: 24, backgroundColor: colors.amber, borderWidth: 3, borderColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { ...type.display, textAlign: 'center' },
  doneSub: { ...type.body, textAlign: 'center', marginTop: space.xs, maxWidth: 320, alignSelf: 'center' },
});
