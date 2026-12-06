import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api, type RecipeSummary } from '../../api';
import { useApp, useBusy, useFeedback } from '../../providers';
import { BowlPhoto, Empty, ErrorNote, FadeIn, IconButton, Mascot, PrimaryButton, Screen, Tap, Title, TopBar, WavyRule } from '../../components';
import { favouriteIds, toggleFavourite } from '../../services';
import { dishPhoto, Clock, Heart } from '../../constants';
import { DIET_SHORT, rupees } from '../../utils';
import { colors, font, space, type } from '../../theme';

/**
 * 09 · Favourites — the dishes you tapped the heart on, newest first.
 * Bookmarks live on this device; the recipe details come from the API so
 * names, prices and times stay current.
 */
export function FavouritesScreen() {
  const { back, go, tab, plan } = useApp();
  const { notify } = useFeedback();
  const [items, setItems] = useState<RecipeSummary[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  useBusy(items === null && !error, 'Finding your favourites…');

  useEffect(() => {
    let alive = true;
    setError(null);
    (async () => {
      try {
        const ids = await favouriteIds();
        if (ids.length === 0) {
          if (alive) setItems([]);
          return;
        }
        const all = await api.recipes();
        const byId = new Map(all.map((r) => [r.id, r]));
        // Keep the saved order (newest first); drop dishes that no longer exist.
        if (alive) setItems(ids.map((id) => byId.get(id)).filter((r): r is RecipeSummary => !!r));
      } catch (e) {
        if (alive) setError(e);
      }
    })();
    return () => {
      alive = false;
    };
  }, [attempt]);

  const unlike = useCallback(
    async (r: RecipeSummary) => {
      const on = await toggleFavourite(r.id);
      if (on) return; // was not saved after all; leave the list alone
      setItems((list) => (list ?? []).filter((x) => x.id !== r.id));
      notify(`Removed ${r.name}`, 'info');
    },
    [notify],
  );

  const count = items?.length ?? 0;

  return (
    <Screen testID="screen-favourites">
      <TopBar onBack={back} />
      <Title sub={count > 0 ? `${count} ${count === 1 ? 'dish' : 'dishes'} you love. Tap one to cook it again.` : 'Dishes you love, in one place.'}>Favourites</Title>

      {error ? <ErrorNote error={error} context="recipe" onRetry={() => setAttempt((a) => a + 1)} /> : null}

      {items && items.length === 0 ? (
        <Empty
          art={<Mascot mood="eating" size={110} />}
          title="No favourites yet"
          body="Tap the heart on any recipe and it will wait for you here."
          action={<PrimaryButton title={plan ? 'Open my week' : 'Plan a week'} onPress={() => (plan ? tab('week') : go({ name: 'planner' }))} />}
        />
      ) : null}

      {items?.map((r, i) => (
        <FadeIn key={r.id} delay={Math.min(i, 8) * 30}>
          <View style={styles.row}>
            <Tap onPress={() => go({ name: 'recipe', recipeId: r.id, servings: 1 })} style={styles.main} scaleTo={0.98} accessibilityLabel={`Open ${r.name}`} testID={`fav-${r.id}`}>
              <BowlPhoto source={dishPhoto({ id: r.id, name: r.name })} size={62} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={2}>
                  {r.name}
                </Text>
                <View style={styles.meta}>
                  <Clock size={14} color={colors.inkFaint} weight="bold" />
                  <Text style={styles.metaText}>
                    {r.time_min} min · {rupees(r.cost_per_person_inr)} a plate · {DIET_SHORT[r.diet] ?? r.diet}
                  </Text>
                </View>
              </View>
            </Tap>
            <IconButton onPress={() => void unlike(r)} label={`Remove ${r.name} from favourites`} testID={`unfav-${r.id}`}>
              <Heart size={22} color={colors.red} weight="fill" />
            </IconButton>
          </View>
          <WavyRule color={colors.line} style={{ marginLeft: 76, width: 'auto' }} />
        </FadeIn>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { fontFamily: font.displayBold, fontSize: 17, lineHeight: 22, color: colors.ink },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  metaText: { ...type.caption, color: colors.inkSoft },
});
