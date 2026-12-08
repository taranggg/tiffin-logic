import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Plan } from '../../../api';
import { useApp } from '../../../providers/AppStateProvider';
import { dishPhoto, ArrowRight, Check, Fire, Moon, Trophy } from '../../../constants';
import { useT, WEEKDAY_HI } from '../../../i18n';
import { groupByDay, mealKey, cookingStreak, greeting, prepFor, todayInPlan, todaysMeals } from '../../../logic';
import { colors, font, radius, space, type } from '../../../theme';
import { BowlPhoto } from '../../media/BowlPhoto';
import { PrimaryButton } from '../../buttons/PrimaryButton';
import { Tap } from '../../primitives/Tap';
import { MascotSays } from '../../illustrations/Mascot';
import { useLayout } from '../../../hooks';

const SLOT_SHORT = { breakfast: 'slot.breakfast', lunch: 'slot.lunch', evening_snack: 'slot.evening_snack', dinner: 'slot.dinner' } as const;

/**
 * The top of the Week screen: Tiffin Buddy says what day it is and what to
 * cook next, lists today's meals, warns about tonight's soak or prep, and
 * keeps the cooking streak in view.
 */
export function TodayCard({ plan, now = new Date() }: { plan: Plan; now?: Date }) {
  const { cooked, cookLog, go } = useApp();
  const { t, lang, display } = useT();
  // Wide screens: today's meals side by side, like a little menu board.
  const { split } = useLayout();
  const days = useMemo(() => groupByDay(plan), [plan]);
  const { day, phase } = todayInPlan(plan, now);
  const { meals, next } = todaysMeals(plan.meals, day, cooked);
  const prep = phase === 'during' ? prepFor(plan.prep_tips, day + 1) : [];
  const streak = cookingStreak(cookLog, now);
  const weekdayEn = days.find((d) => d.day === day)?.weekdayLong ?? '';
  const weekday = lang === 'hi' ? WEEKDAY_HI[weekdayEn] ?? weekdayEn : weekdayEn;

  if (phase === 'after') {
    return (
      <View style={styles.card} testID="today-card">
        <MascotSays mood="saving" text={t('today.after')} titleFont={display} size={64} />
        <PrimaryButton title={t('today.wrapDone')} onPress={() => go({ name: 'wrap' })} compact testID="open-wrap" />
      </View>
    );
  }

  const text = `${t(`today.${greeting(now)}`)} ${t('today.title', { weekday, day, total: plan.input.duration_days })}`;
  const sub = next ? t('today.next', { dish: next.recipe_name }) : t('today.allDone');

  return (
    <View style={styles.card} testID="today-card">
      <MascotSays mood={next ? 'eating' : 'cheer'} text={text} sub={sub} titleFont={display} size={64} style={{ marginBottom: -space.sm }} />

      <View style={[styles.meals, split && styles.mealsRow]}>
        {meals.map((m) => {
          const done = !!cooked[mealKey(m)];
          return (
            <Tap
              key={m.slot}
              onPress={() => go({ name: 'recipe', recipeId: m.recipe_id, servings: m.servings, day: m.day, slot: m.slot })}
              style={[styles.meal, split && styles.mealTile, done && styles.mealDone]}
              scaleTo={0.98}
              accessibilityLabel={`${t(SLOT_SHORT[m.slot])}: ${m.recipe_name}${done ? ', cooked' : ''}`}
              testID={`today-${m.slot}`}
            >
              <BowlPhoto source={dishPhoto({ id: m.recipe_id, name: m.recipe_name })} size={38} />
              <View style={{ flex: 1 }}>
                <Text style={styles.slot}>{t(SLOT_SHORT[m.slot])}</Text>
                <Text style={[styles.dish, done && styles.dishDone]} numberOfLines={1}>
                  {m.recipe_name}
                </Text>
              </View>
              {done ? (
                <View style={styles.tick}>
                  <Check size={12} color={colors.white} weight="bold" />
                </View>
              ) : null}
            </Tap>
          );
        })}
      </View>

      {next ? (
        <PrimaryButton
          title={t('today.start')}
          onPress={() => go({ name: 'cook', recipeId: next.recipe_id, servings: next.servings, day: next.day, slot: next.slot })}
          compact
          testID="today-start"
        />
      ) : null}

      {prep.length ? (
        <View style={styles.prep} testID="today-prep">
          <Moon size={18} color={colors.amberDark} weight="fill" />
          <Text style={styles.prepText}>
            <Text style={styles.prepLabel}>{t('today.prep')}: </Text>
            {prep.join(' ')}
          </Text>
        </View>
      ) : null}

      <View style={styles.foot}>
        <View style={styles.streak} testID="streak">
          <Fire size={18} color={streak.days ? colors.red : colors.inkFaint} weight={streak.days ? 'fill' : 'regular'} />
          <Text style={styles.streakText} numberOfLines={2}>
            {streak.days === 0 ? t('today.streakStart') : streak.days === 1 ? t('today.streakOne') : t('today.streak', { n: streak.days })}
            {streak.days > 0 && !streak.cookedToday ? <Text style={styles.keep}>{`  ${t('today.keep')}`}</Text> : null}
          </Text>
        </View>
        <Tap onPress={() => go({ name: 'wrap' })} style={styles.wrapLink} accessibilityRole="link" accessibilityLabel={t('today.wrap')} testID="open-wrap">
          <Trophy size={16} color={colors.tealDark} weight="bold" />
          <Text style={styles.wrapText}>{t('today.wrap')}</Text>
          <ArrowRight size={14} color={colors.tealDark} weight="bold" />
        </Tap>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.amberMist, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.amberSoft, padding: space.md, gap: space.md, marginBottom: space.lg },
  meals: { gap: space.xs },
  meal: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.white, borderRadius: radius.md, paddingHorizontal: space.sm, paddingVertical: 6 },
  mealsRow: { flexDirection: 'row', gap: space.sm },
  mealTile: { flex: 1, minWidth: 0 },
  mealDone: { opacity: 0.7 },
  slot: { ...type.caption, color: colors.inkFaint },
  dish: { fontFamily: font.bodySemi, fontSize: 15, color: colors.ink },
  dishDone: { textDecorationLine: 'line-through', color: colors.inkSoft },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' },
  prep: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', backgroundColor: colors.white, borderRadius: radius.md, padding: space.md, borderLeftWidth: 3, borderLeftColor: colors.amber },
  prepText: { flex: 1, fontFamily: font.body, fontSize: 14.5, lineHeight: 20, color: colors.ink },
  prepLabel: { fontFamily: font.bodyBold },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  streakText: { fontFamily: font.bodySemi, fontSize: 13.5, color: colors.ink, flexShrink: 1 },
  keep: { fontFamily: font.body, color: colors.inkSoft },
  wrapLink: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  wrapText: { fontFamily: font.bodyBold, fontSize: 13.5, color: colors.tealDark },
});
