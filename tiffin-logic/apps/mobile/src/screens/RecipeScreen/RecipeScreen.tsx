import React, { useCallback, useEffect, useState } from 'react';
import { Image, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, type RecipeDetail, type Slot } from '../../api';
import { useApp, useBusy, useFeedback } from '../../providers';
import {
  BrushLabel,
  Sparkle,
  WaveEdge,
  WavyRule,
  ErrorState,
  IconButton,
  PrimaryButton,
  SecondaryButton,
  Tap,
} from '../../components';
import { favouriteIds, toggleFavourite } from '../../services';
import {
  dishPhoto,
  ArrowLeft,
  ArrowUpRight,
  Barbell,
  Check,
  CheckCircle,
  Clock,
  CookingPot,
  CurrencyInr,
  Heart,
  Play,
} from '../../constants';
import { DIET_LABEL, SHORT_APPLIANCE, SLOT_LABEL, gramsWeight, rupees } from '../../utils';
import { mealKey } from '../../logic';
import { colors, font, radius, space, type } from '../../theme';
import { useLayout } from '../../hooks';

/** 04 · Recipe — "Make the next meal feel achievable." */
export function RecipeScreen({
  recipeId,
  servings,
  day,
  slot,
}: {
  recipeId: string;
  servings: number;
  day?: number;
  slot?: Slot;
}) {
  const { readMax, wideMax, gutter, split } = useLayout();
  const { back, go, cooked, markCooked } = useApp();
  const { notify } = useFeedback();
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  useBusy(!recipe && !error, 'Opening the recipe…');
  const [loved, setLoved] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const inPlan = day !== undefined && slot !== undefined;
  const isCooked = inPlan ? !!cooked[mealKey({ day, slot })] : false;

  const load = useCallback(() => setAttempt((a) => a + 1), []);

  useEffect(() => {
    let alive = true;
    setError(null);
    api
      .recipe(recipeId)
      .then((r) => alive && setRecipe(r))
      .catch((e) => alive && setError(e));
    void favouriteIds().then((ids) => alive && setLoved(ids.includes(recipeId)));
    return () => {
      alive = false;
    };
  }, [recipeId, attempt]);

  const scale = Math.max(1, servings || 1);
  const photo = dishPhoto({ id: recipeId, name: recipe?.name });

  const love = async () => {
    const on = await toggleFavourite(recipeId);
    setLoved(on);
    notify(on ? 'Saved to your favourites' : 'Removed from favourites', on ? 'success' : 'info');
  };

  const toggleCooked = () => {
    if (!inPlan) {
      notify('Nice! Enjoy your meal', 'success');
      return;
    }
    markCooked({ day, slot }, !isCooked);
    notify(isCooked ? 'Marked as not cooked yet' : 'Marked as cooked. One more done!', isCooked ? 'info' : 'success');
  };

  const describe = (r: RecipeDetail) => {
    const diet = (DIET_LABEL[r.diet] ?? r.diet).toLowerCase();
    const protein = Math.round(r.nutrition_per_serving.protein_g);
    const lead =
      protein >= 15 ? `A high-protein ${diet} dish` : `A ${r.skill === 'easy' ? 'simple' : 'homestyle'} ${diet} dish`;
    return `${lead}, ready in about ${r.time_min} minutes.${r.prep_ahead ? ` ${r.prep_ahead[0].toUpperCase()}${r.prep_ahead.slice(1)}.` : ''}`;
  };

  const heroBar = (
    <View style={styles.heroBar}>
      <IconButton onPress={back} label="Go back" tone="glass" testID="back">
        <ArrowLeft size={22} color={colors.ink} weight="bold" />
      </IconButton>
      <IconButton
        onPress={() => void love()}
        label={loved ? 'Remove from favourites' : 'Save to favourites'}
        tone="glass"
      >
        <Heart size={22} color={loved ? colors.red : colors.ink} weight={loved ? 'fill' : 'bold'} />
      </IconButton>
    </View>
  );

  const intro = recipe ? (
    <>
      {inPlan ? (
        <Text style={styles.context}>
          Day {day} · {SLOT_LABEL[slot]}
          {isCooked ? ' · Cooked' : ''}
        </Text>
      ) : null}
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">
          {recipe.name}
        </Text>
        <Sparkle size={22} style={{ marginLeft: 4, marginTop: 4 }} />
      </View>
      <Text style={styles.desc}>{describe(recipe)}</Text>

      <View style={styles.metaRow}>
        <Meta icon={<Clock size={18} color={colors.red} weight="bold" />} text={`${recipe.time_min} min`} />
        <Meta
          icon={<CookingPot size={18} color={colors.red} weight="bold" />}
          text={SHORT_APPLIANCE[recipe.appliances[0]] ?? 'Stove'}
        />
        <Meta
          icon={<CurrencyInr size={18} color={colors.red} weight="bold" />}
          text={`${rupees(recipe.cost_per_person_inr)} / serving`}
        />
        <Meta
          icon={<Barbell size={18} color={colors.red} weight="bold" />}
          text={`${Math.round(recipe.nutrition_per_serving.protein_g)} g protein`}
        />
      </View>
    </>
  ) : null;

  const method = recipe ? (
    <View style={styles.columns}>
      <View style={[styles.colLeft, split && styles.ingPanel]}>
        <Text style={styles.colHead}>
          Ingredients{' '}
          <Text style={styles.colHeadSmall}>
            ({scale} {scale === 1 ? 'serving' : 'servings'})
          </Text>
        </Text>
        {recipe.ingredient_details.map((ing) => (
          <View key={ing.item} style={styles.ingRow}>
            <View style={styles.bullet} />
            <Text style={[styles.ingName, split && styles.ingNameWide]}>{ing.name}</Text>
            <Text style={[styles.ingQty, split && styles.ingQtyWide]}>{gramsWeight(ing.grams * scale)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.colRight}>
        <Text style={styles.colHead}>Steps</Text>
        {recipe.steps.map((text, i) => (
          <View key={`${i}-${text}`} style={styles.stepRow}>
            <View style={[styles.stepNum, isCooked && { backgroundColor: colors.teal }]}>
              {isCooked ? (
                <Check size={12} color={colors.white} weight="bold" />
              ) : (
                <Text style={styles.stepNumText}>{i + 1}</Text>
              )}
            </View>
            <Text style={[styles.stepText, split && styles.stepTextWide]}>{text}</Text>
          </View>
        ))}
      </View>
    </View>
  ) : null;

  const extras = recipe ? (
    <>
      {/* YouTube: a search for this dish, never an invented video id. */}
      <Tap
        onPress={() =>
          void Linking.openURL(
            `https://www.youtube.com/results?search_query=${encodeURIComponent(`${recipe.name} recipe`)}`,
          ).catch(() => notify('Could not open YouTube on this device', 'error'))
        }
        accessibilityRole="link"
        accessibilityLabel="Watch this recipe on YouTube"
        scaleTo={0.98}
      >
        <BrushLabel color={colors.amberSoft} variant={2} style={styles.video}>
          <View style={styles.videoInner}>
            <View style={styles.thumb}>
              <Image source={photo} style={StyleSheet.absoluteFill} resizeMode="cover" />
              <View style={styles.play}>
                <Play size={14} color={colors.white} weight="fill" />
              </View>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={styles.videoTitle}>Watch recipe on YouTube</Text>
                <ArrowUpRight size={15} color={colors.ink} weight="bold" />
              </View>
              <Text style={styles.videoSub}>Opens a search, so you can pick a cook you trust</Text>
            </View>
          </View>
        </BrushLabel>
      </Tap>

      <View style={styles.bottomRow}>
        <PrimaryButton
          title="Start cooking"
          onPress={() => go({ name: 'cook', recipeId, servings: scale, day, slot })}
          icon={<Play size={16} color={colors.white} weight="fill" />}
          style={{ flex: 1.1 }}
          compact
          testID="start-cooking"
        />
        <SecondaryButton
          title={isCooked ? 'Cooked' : 'Mark cooked'}
          onPress={toggleCooked}
          icon={
            isCooked ? (
              <CheckCircle size={20} color={colors.teal} weight="fill" />
            ) : (
              <Check size={18} color={colors.teal} weight="bold" />
            )
          }
          style={{ flex: 1 }}
          testID="mark-cooked"
        />
      </View>

      <Text style={styles.nutritionText}>
        Per serving: {Math.round(recipe.nutrition_per_serving.kcal)} kcal,{' '}
        {Math.round(recipe.nutrition_per_serving.carbs_g)} g carbs, {Math.round(recipe.nutrition_per_serving.fat_g)} g
        fat, {Math.round(recipe.nutrition_per_serving.fibre_g)} g fibre
      </Text>
    </>
  ) : null;

  // Wide screens: the dish as a photo card on the left with what to do about
  // it underneath; the recipe itself, ingredients beside steps, on the right.
  if (split) {
    return (
      <View style={styles.root} testID="screen-recipe">
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
          <View style={[styles.wide, { maxWidth: wideMax, paddingHorizontal: gutter }]}>
            {error ? <ErrorState error={error} context="recipe" onRetry={load} onBack={back} /> : null}
            {recipe ? (
              <View style={styles.wideRow}>
                <View style={styles.wideSide}>
                  <View style={styles.photoCard}>
                    <Image
                      source={photo}
                      style={StyleSheet.absoluteFill}
                      resizeMode="cover"
                      accessibilityLabel={recipe.name}
                    />
                    {heroBar}
                  </View>
                  {extras}
                </View>
                <View style={styles.wideMain}>
                  {intro}
                  <WavyRule style={{ marginVertical: space.xl }} />
                  {method}
                </View>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root} testID="screen-recipe">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        {/* Hero photo, melting into the page */}
        <View style={styles.hero}>
          <Image
            source={photo}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityLabel={recipe?.name ?? 'Dish photo'}
          />
          <WaveEdge height={30} />
          {heroBar}
        </View>

        <View style={[styles.sheet, { maxWidth: readMax, paddingHorizontal: gutter }]}>
          {error ? <ErrorState error={error} context="recipe" onRetry={load} onBack={back} /> : null}
          {intro}
          {recipe ? <WavyRule style={{ marginVertical: space.lg }} /> : null}
          {method}
          {extras}
        </View>
      </ScrollView>
    </View>
  );
}

function Meta({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <View style={styles.meta}>
      {icon}
      <Text style={styles.metaText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  hero: { height: 260, backgroundColor: colors.paperDeep, overflow: 'hidden' },
  heroBar: {
    position: 'absolute',
    top: space.md,
    left: space.lg,
    right: space.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  sheet: { width: '100%', alignSelf: 'center', paddingTop: space.xs, paddingBottom: space.xxl },

  wide: { width: '100%', alignSelf: 'center', paddingTop: space.xxl, paddingBottom: space.xxxl },
  wideRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xxxl },
  wideSide: { width: 380 },
  wideMain: { flex: 1, minWidth: 0, paddingTop: space.xs },
  photoCard: { height: 300, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.paperDeep },
  ingPanel: { backgroundColor: colors.paperWarm, borderRadius: radius.md, padding: space.lg, alignSelf: 'flex-start' },
  ingNameWide: { fontSize: 15, lineHeight: 21 },
  ingQtyWide: { fontSize: 14 },
  stepTextWide: { fontSize: 15.5, lineHeight: 23 },
  context: { ...type.label, color: colors.tealDark, marginBottom: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  title: { ...type.display, flexShrink: 1 },
  desc: { ...type.body, marginTop: space.xs },

  metaRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.sm, marginTop: space.md },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontFamily: font.bodyBold, fontSize: 13.5, color: colors.ink },

  columns: { flexDirection: 'row', gap: space.lg },
  colLeft: { flex: 1 },
  colRight: { flex: 1.15 },
  colHead: { fontFamily: font.displayBold, fontSize: 17, color: colors.ink, marginBottom: space.sm },
  colHeadSmall: { fontFamily: font.body, fontSize: 12.5, color: colors.inkSoft },

  ingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: 4 },
  bullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.red, marginTop: 8 },
  ingName: { fontFamily: font.bodyMedium, fontSize: 13.5, color: colors.ink, flex: 1, lineHeight: 19 },
  ingQty: { fontFamily: font.bodySemi, fontSize: 13, color: colors.inkSoft, fontVariant: ['tabular-nums'] },

  stepRow: { flexDirection: 'row', gap: space.sm, marginBottom: space.md },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNumText: { fontFamily: font.bodyBold, fontSize: 12, color: colors.white },
  stepText: { flex: 1, fontFamily: font.body, fontSize: 13.5, lineHeight: 19, color: colors.inkSoft },

  video: { alignSelf: 'stretch', marginTop: space.lg, paddingVertical: space.md, paddingHorizontal: space.lg },
  videoInner: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  thumb: {
    width: 84,
    height: 54,
    borderRadius: radius.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  videoTitle: { fontFamily: font.bodyBold, fontSize: 14.5, color: colors.ink },
  videoSub: { ...type.caption, color: colors.inkSoft },

  bottomRow: { flexDirection: 'row', gap: space.md, marginTop: space.xl, alignItems: 'center' },
  nutritionText: { ...type.caption, marginTop: space.lg, textAlign: 'center' },
});
