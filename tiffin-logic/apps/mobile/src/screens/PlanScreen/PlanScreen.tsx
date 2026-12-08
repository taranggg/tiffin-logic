import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Meal } from '../../api';
import { useApp, useFeedback } from '../../providers';
import {
  Banner,
  Blob,
  Columns,
  Sparkle,
  WavyRule,
  BowlPhoto,
  Empty,
  FadeIn,
  IconButton,
  Mascot,
  MascotSays,
  Pot,
  PrimaryButton,
  ProgressBar,
  Screen,
  SectionHead,
  Sheet,
  Tap,
  Title,
  TopBar,
  TodayCard,
} from '../../components';
import { useT } from '../../i18n';
import {
  dishPhoto,
  ArrowRight,
  ArrowsLeftRight,
  BowlFood,
  CaretRight,
  Check,
  CheckCircle,
  CookingPot,
  Fire,
  PencilSimple,
  ShoppingCart,
  User,
} from '../../constants';
import { GOAL_LABEL, SLOT_LABEL, dietsLabel, dietsOf, rupees } from '../../utils';
import { budgetUsedPercent, dailyAverages, grocerySections, groupByDay, mealKey, nextMeal } from '../../logic';
import { colors, font, radius, space, type } from '../../theme';
import { useLayout } from '../../hooks';

/** 03 · Weekly plan — "A week of meals at a glance", plus what to do next. */
export function PlanScreen() {
  const { plan, cooked, bought, markCooked, go, tab, isSample } = useApp();
  const { t, display } = useT();
  const { notify } = useFeedback();
  const [openDay, setOpenDay] = useState<number | null>(null);
  const { split } = useLayout();

  const days = useMemo(() => (plan ? groupByDay(plan) : []), [plan]);
  const toBuy = useMemo(() => (plan ? grocerySections(plan.grocery_list).flatMap((s) => s.items) : []), [plan]);

  if (!plan) {
    return (
      <Screen testID="screen-week">
        <TopBar />
        <Empty
          art={<Mascot mood="planning" size={110} />}
          title="No plan yet"
          body="Answer five quick questions and we will plan a week of meals that fits your budget."
          action={<PrimaryButton title="Make my plan" onPress={() => go({ name: 'planner' })} />}
        />
      </Screen>
    );
  }

  const { budget, input } = plan;
  const spent = Math.round(budget.total_eaten_cost_inr);
  const limit = Math.round(budget.budget_inr);
  const people = input.adults + (input.children ?? 0);
  const avg = dailyAverages(plan);
  const boughtCount = toBuy.filter((i) => bought[i.ingredient_id]).length;
  const cookedCount = plan.meals.filter((m) => cooked[mealKey(m)]).length;
  const upNext = nextMeal(days, cooked);
  const shoppingLeft = toBuy.length - boughtCount;

  const title = input.duration_days === 7 ? 'Your weekly plan' : `Your ${input.duration_days}-day plan`;
  const goalWord = (GOAL_LABEL[input.goal ?? 'balanced'] ?? 'Balanced').toLowerCase();
  const sub = budget.fits_budget
    ? `A ${goalWord}, ${dietsLabel(dietsOf(input)).toLowerCase()} plan within your budget.`
    : `A ${goalWord} plan, a little over budget. Ask Plan Chat to trim it.`;

  const sheetDay = openDay ? days.find((d) => d.day === openDay) : undefined;

  const toggleCooked = (meal: Meal) => {
    const on = !cooked[mealKey(meal)];
    markCooked(meal, on);
    notify(on ? `${meal.recipe_name} marked as cooked` : 'Marked as not cooked yet', on ? 'success' : 'info');
  };

  // The page in pieces: phones stack them, wide screens lay them out in two columns.
  const sampleBlock = (
    <>
      {isSample ? (
        <View style={styles.sample} testID="sample-banner">
          <MascotSays
            mood="planning"
            text={t('sample.title')}
            sub={t('sample.body')}
            titleFont={display}
            size={58}
            tone="teal"
            style={{ marginBottom: -space.md }}
          />
          <PrimaryButton
            title={t('sample.cta')}
            onPress={() => go({ name: 'planner' })}
            compact
            testID="sample-make-mine"
          />
        </View>
      ) : null}
    </>
  );
  const moneyBlock = (
    <>
      {/* Money first */}
      <FadeIn>
        <View style={styles.moneyRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.money} testID="plan-spend">
              {rupees(spent)} <Text style={styles.moneyOf}>of {rupees(limit)}</Text>
            </Text>
            <ProgressBar
              value={budgetUsedPercent(spent, limit)}
              color={budget.fits_budget ? colors.teal : colors.red}
              style={{ marginTop: space.sm }}
            />
          </View>
          <View style={[styles.leftPill, { backgroundColor: budget.fits_budget ? colors.tealSoft : colors.redSoft }]}>
            <Text style={[styles.leftText, { color: budget.fits_budget ? colors.ink : colors.redDark }]}>
              {budget.fits_budget
                ? `${rupees(budget.money_left_inr)} left`
                : `${rupees(Math.abs(budget.gap_inr))} over`}
            </Text>
          </View>
        </View>

        <View style={styles.stats}>
          <Stat icon={<BowlFood size={22} color={colors.ink} />} value={`~${avg.protein} g`} label="protein/day" />
          <Stat
            icon={<Fire size={22} color={colors.red} />}
            value={`~${avg.kcal.toLocaleString('en-IN')}`}
            label="kcal/day"
          />
          <Stat
            icon={<User size={22} color={colors.ink} />}
            value={`${people}`}
            label={people === 1 ? 'person' : 'people'}
          />
        </View>
      </FadeIn>
    </>
  );
  const warnBlock = (
    <>
      {budget.warnings.length > 0 ? (
        <Banner
          tone={budget.fits_budget ? 'warning' : 'error'}
          style={{ marginTop: space.lg }}
          message={budget.warnings[0]}
          action={budget.fits_budget ? undefined : 'Ask Plan Chat to make it cheaper'}
          onAction={budget.fits_budget ? undefined : () => tab('chat')}
        />
      ) : null}
    </>
  );
  const journeyBlock = (
    <>
      {/* What's next — the journey from plan to plate */}
      <FadeIn delay={80}>
        <View style={styles.journey} testID="journey-card">
          <View style={styles.journeySteps}>
            <JourneyStep label="Plan" done detail="Ready" />
            <View style={[styles.journeyLine, styles.journeyLineDone]} />
            <JourneyStep
              label="Shop"
              done={shoppingLeft === 0}
              active={shoppingLeft > 0}
              detail={`${boughtCount}/${toBuy.length}`}
            />
            <View style={[styles.journeyLine, shoppingLeft === 0 && styles.journeyLineDone]} />
            <JourneyStep
              label="Cook"
              done={cookedCount === plan.meals.length}
              active={shoppingLeft === 0}
              detail={`${cookedCount}/${plan.meals.length}`}
            />
          </View>
          {shoppingLeft > 0 ? (
            <Tap
              onPress={() => tab('grocery')}
              style={styles.nextRow}
              scaleTo={0.98}
              accessibilityLabel={`Next: buy ${shoppingLeft} items`}
              testID="next-shop"
            >
              <View style={styles.nextIcon}>
                <ShoppingCart size={20} color={colors.white} weight="fill" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.nextLabel}>Next step</Text>
                <Text style={styles.nextTitle}>
                  {boughtCount === 0
                    ? 'Get your groceries'
                    : `${shoppingLeft} ${shoppingLeft === 1 ? 'item' : 'items'} left to buy`}
                </Text>
              </View>
              <ArrowRight size={20} color={colors.ink} weight="bold" />
            </Tap>
          ) : upNext ? (
            <Tap
              onPress={() =>
                go({
                  name: 'recipe',
                  recipeId: upNext.recipe_id,
                  servings: upNext.servings,
                  day: upNext.day,
                  slot: upNext.slot,
                })
              }
              style={styles.nextRow}
              scaleTo={0.98}
              accessibilityLabel={`Cook next: ${upNext.recipe_name}`}
              testID="next-cook"
            >
              <BowlPhoto source={dishPhoto({ id: upNext.recipe_id, name: upNext.recipe_name })} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.nextLabel}>
                  Cook next · {days.find((d) => d.day === upNext.day)?.weekday} {SLOT_LABEL[upNext.slot].toLowerCase()}
                </Text>
                <Text style={styles.nextTitle} numberOfLines={1}>
                  {upNext.recipe_name}
                </Text>
              </View>
              <ArrowRight size={20} color={colors.ink} weight="bold" />
            </Tap>
          ) : (
            <View style={styles.nextRow}>
              <CheckCircle size={28} color={colors.teal} weight="fill" />
              <Text style={[styles.nextTitle, { flex: 1 }]}>Every meal cooked. Well done!</Text>
              <Tap onPress={() => go({ name: 'planner' })} style={styles.againPill} accessibilityLabel="Plan next week">
                <Text style={styles.againText}>Plan next week</Text>
              </Tap>
            </View>
          )}
        </View>
      </FadeIn>
    </>
  );
  const daysBlock = (
    <>
      <SectionHead style={{ marginTop: space.xl }} right={<Text style={styles.tapHint}>Tap a day</Text>}>
        Day by day
      </SectionHead>

      {/* Day by day */}
      {days.map((d, i) => {
        const lead = d.meals[0];
        const rest = d.meals.slice(1);
        const allCooked = d.meals.every((m) => cooked[mealKey(m)]);
        return (
          <FadeIn key={d.day} delay={60 + i * 35}>
            <Tap
              onPress={() => setOpenDay(d.day)}
              scaleTo={0.98}
              accessibilityLabel={`${d.weekdayLong}: ${d.meals.map((m) => m.recipe_name).join(', ')}`}
              style={styles.dayRow}
              testID={`day-${d.day}`}
            >
              <View style={styles.dayCol}>
                <View style={styles.dayBlob}>
                  <Blob color={i % 2 === 0 ? colors.amberSoft : colors.tealSoft} variant={i % 2 === 0 ? 0 : 1} />
                  <Text style={styles.dayText}>{d.weekday}</Text>
                </View>
                <Text style={styles.dayCost}>{rupees(d.cost)}</Text>
              </View>

              <View style={styles.dayBody}>
                <View style={styles.leadRow}>
                  <Text style={[styles.lead, cooked[mealKey(lead)] && styles.cookedText]} numberOfLines={2}>
                    {lead?.recipe_name}
                  </Text>
                </View>
                {rest.map((m) => (
                  <Text key={m.slot} style={styles.restLine} numberOfLines={1}>
                    {SLOT_LABEL[m.slot]}:{' '}
                    <Text style={[styles.restName, cooked[mealKey(m)] && styles.cookedText]}>{m.recipe_name}</Text>
                  </Text>
                ))}
              </View>

              <View>
                <BowlPhoto source={dishPhoto({ id: lead?.recipe_id, name: lead?.recipe_name })} size={64} />
                {allCooked ? (
                  <View style={styles.cookedBadge}>
                    <Check size={12} color={colors.white} weight="bold" />
                  </View>
                ) : i % 3 === 0 ? (
                  <Sparkle size={16} style={{ position: 'absolute', right: -12, top: 2 }} />
                ) : null}
              </View>
            </Tap>
            <WavyRule color={colors.lineSoft} style={{ marginVertical: 2 }} strokeWidth={1.2} />
          </FadeIn>
        );
      })}
    </>
  );
  const tipsBlock = (
    <>
      {/* Cook-ahead tips */}
      {plan.prep_tips.length > 0 ? (
        <View style={{ marginTop: space.xl }}>
          <SectionHead>Cook-ahead tips</SectionHead>
          {plan.prep_tips.slice(0, 3).map((tip) => (
            <View key={tip} style={styles.tipRow}>
              <CookingPot size={18} color={colors.amberDark} />
              <Text style={styles.tipText}>{tip}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
  const receiptBlock = (
    <>
      <View style={styles.receipt}>
        <ReceiptLine label="Per meal, per person" value={rupees(budget.cost_per_meal_inr)} strong />
        <ReceiptLine label="Shopping bill" value={rupees(budget.shopping_bill_inr)} />
        {budget.leftover_staples_inr > 0 ? (
          <ReceiptLine label="Staples left in your cupboard" value={rupees(budget.leftover_staples_inr)} />
        ) : null}
      </View>
    </>
  );

  return (
    <Screen testID="screen-week" wide>
      <TopBar
        right={
          <View style={{ flexDirection: 'row', marginRight: -8 }}>
            <IconButton
              onPress={() => go({ name: 'planner', step: 'review' })}
              label="Edit plan answers"
              testID="edit-plan"
            >
              <PencilSimple size={22} color={colors.ink} weight="bold" />
            </IconButton>
          </View>
        }
      />

      <Title sub={sub}>{title}</Title>

      {/* Wide screens: the week itself on the left, the money and what to do next beside it. */}
      {split ? (
        <Columns
          aside={
            <>
              <View style={styles.panel}>{moneyBlock}</View>
              {warnBlock}
              {journeyBlock}
              <View style={styles.panelReceipt}>{receiptBlock}</View>
            </>
          }
        >
          {sampleBlock}
          <TodayCard plan={plan} />
          {daysBlock}
          {tipsBlock}
        </Columns>
      ) : (
        <>
          {sampleBlock}
          <TodayCard plan={plan} />
          {moneyBlock}
          {warnBlock}
          {journeyBlock}
          {daysBlock}
          {tipsBlock}
          {receiptBlock}
        </>
      )}

      {/* Day sheet */}
      <Sheet visible={!!sheetDay} onClose={() => setOpenDay(null)} title={sheetDay?.weekdayLong}>
        <Text style={styles.sheetSub}>
          Day {sheetDay?.day} · {rupees(sheetDay?.cost ?? 0)} · tap a dish for its recipe
        </Text>
        {sheetDay?.meals.map((meal) => {
          const done = !!cooked[mealKey(meal)];
          return (
            <View key={meal.slot} style={styles.sheetRow}>
              <Tap
                onPress={() => {
                  setOpenDay(null);
                  go({
                    name: 'recipe',
                    recipeId: meal.recipe_id,
                    servings: meal.servings,
                    day: meal.day,
                    slot: meal.slot,
                  });
                }}
                scaleTo={0.98}
                accessibilityLabel={`Open recipe ${meal.recipe_name}`}
                style={styles.sheetMain}
                testID={`sheet-recipe-${meal.slot}`}
              >
                <BowlPhoto source={dishPhoto({ id: meal.recipe_id, name: meal.recipe_name })} size={52} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.sheetSlot}>{SLOT_LABEL[meal.slot]}</Text>
                  <Text style={[styles.sheetName, done && styles.cookedText]} numberOfLines={2}>
                    {meal.recipe_name}
                  </Text>
                  <Text style={styles.sheetMeta}>
                    {rupees(meal.cost_inr)} · {meal.time_min} min
                  </Text>
                </View>
                <CaretRight size={16} color={colors.inkFaint} weight="bold" />
              </Tap>
              <View style={styles.sheetActions}>
                <IconButton
                  onPress={() => toggleCooked(meal)}
                  label={done ? `Mark ${meal.recipe_name} as not cooked` : `Mark ${meal.recipe_name} as cooked`}
                  tone={done ? 'soft' : 'outline'}
                  size={36}
                >
                  <Check size={16} color={done ? colors.tealDark : colors.inkSoft} weight="bold" />
                </IconButton>
                <IconButton
                  onPress={() => {
                    setOpenDay(null);
                    go({ name: 'swap', day: meal.day, slot: meal.slot });
                  }}
                  label={`Swap ${SLOT_LABEL[meal.slot]}`}
                  tone="outline"
                  size={36}
                  testID={`sheet-swap-${meal.slot}`}
                >
                  <ArrowsLeftRight size={16} color={colors.amberDark} weight="bold" />
                </IconButton>
              </View>
            </View>
          );
        })}
      </Sheet>
    </Screen>
  );
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <View style={styles.stat} accessibilityLabel={`${value} ${label}`}>
      {icon}
      <View>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
    </View>
  );
}

function JourneyStep({
  label,
  detail,
  done,
  active,
}: {
  label: string;
  detail: string;
  done?: boolean;
  active?: boolean;
}) {
  return (
    <View style={styles.jStep} accessibilityLabel={`${label}: ${done ? 'done' : detail}`}>
      <View style={[styles.jDot, done && styles.jDotDone, active && !done && styles.jDotActive]}>
        {done ? <Check size={12} color={colors.white} weight="bold" /> : null}
      </View>
      <Text style={[styles.jLabel, (done || active) && { color: colors.ink }]}>{label}</Text>
      <Text style={styles.jDetail}>{detail}</Text>
    </View>
  );
}

function ReceiptLine({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.receiptLine}>
      <Text style={styles.receiptLabel}>{label}</Text>
      <View style={styles.receiptDots} />
      <Text style={[styles.receiptValue, strong && { color: colors.red }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    padding: space.lg,
  },
  panelReceipt: { paddingHorizontal: space.xs },
  sample: {
    backgroundColor: colors.tealMist,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.tealSoft,
    padding: space.md,
    gap: space.md,
    marginBottom: space.lg,
  },
  moneyRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  money: { ...type.money, fontSize: 22 },
  moneyOf: { fontFamily: font.bodySemi, fontSize: 17, color: colors.inkSoft },
  leftPill: { borderRadius: radius.sm, paddingHorizontal: space.md, paddingVertical: space.sm },
  leftText: { ...type.moneySm },

  stats: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.lg, gap: space.sm },
  stat: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  statValue: { fontFamily: font.bodyBold, fontSize: 15, color: colors.ink, lineHeight: 18 },
  statLabel: { ...type.caption, color: colors.inkSoft, lineHeight: 15 },

  journey: { marginTop: space.lg, backgroundColor: colors.paperWarm, borderRadius: radius.md, padding: space.lg },
  journeySteps: { flexDirection: 'row', alignItems: 'flex-start' },
  jStep: { alignItems: 'center', width: 62 },
  jDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jDotDone: { backgroundColor: colors.teal, borderColor: colors.teal },
  jDotActive: { borderColor: colors.red, borderWidth: 3 },
  jLabel: { fontFamily: font.bodyBold, fontSize: 13, color: colors.inkFaint, marginTop: 4 },
  jDetail: { ...type.caption, fontSize: 11.5, lineHeight: 14 },
  journeyLine: { flex: 1, height: 2, backgroundColor: colors.line, marginTop: 10 },
  journeyLineDone: { backgroundColor: colors.teal },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: space.md,
  },
  nextIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextLabel: { ...type.label, fontSize: 11 },
  nextTitle: { fontFamily: font.bodyBold, fontSize: 16, color: colors.ink },
  againPill: {
    backgroundColor: colors.tealSoft,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 6,
  },
  againText: { fontFamily: font.bodyBold, fontSize: 13, color: colors.ink },

  tapHint: { ...type.caption },

  dayRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  dayCol: { alignItems: 'center', width: 56 },
  dayBlob: { width: 56, height: 32, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontFamily: font.displayBold, fontSize: 15, color: colors.ink },
  dayCost: { fontFamily: font.bodySemi, fontSize: 12, color: colors.inkFaint, marginTop: 2 },
  dayBody: { flex: 1 },
  leadRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lead: { fontFamily: font.displayBold, fontSize: 16.5, lineHeight: 21, color: colors.ink, flexShrink: 1 },
  restLine: { fontFamily: font.body, fontSize: 13.5, color: colors.inkSoft, lineHeight: 19 },
  restName: { fontFamily: font.bodyMedium, color: colors.ink },
  cookedText: { color: colors.inkFaint, textDecorationLine: 'line-through' },
  cookedBadge: {
    position: 'absolute',
    right: -2,
    top: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.teal,
    borderWidth: 2,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },

  tipRow: { flexDirection: 'row', gap: space.sm, paddingVertical: 5 },
  tipText: { flex: 1, ...type.body, fontSize: 14 },

  receipt: { marginTop: space.xl, gap: 6 },
  receiptLine: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  receiptLabel: { fontFamily: font.bodyMedium, fontSize: 14, color: colors.inkSoft },
  receiptDots: {
    flex: 1,
    borderBottomWidth: 1.5,
    borderStyle: 'dotted',
    borderBottomColor: colors.line,
    marginBottom: 5,
  },
  receiptValue: { ...type.moneySm },

  sheetSub: { ...type.small, marginBottom: space.sm },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  sheetMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  sheetSlot: { ...type.label, fontSize: 11 },
  sheetName: { fontFamily: font.displayBold, fontSize: 16, color: colors.ink, lineHeight: 20 },
  sheetMeta: { fontFamily: font.bodyMedium, fontSize: 12.5, color: colors.inkSoft, marginTop: 1 },
  sheetActions: { flexDirection: 'row', gap: 6 },
});
