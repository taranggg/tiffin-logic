import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api, type Plan } from '../../api';
import { useApp, useFeedback, useCelebrate } from '../../providers';
import { ErrorState, FadeIn, Mascot, ProgressBar, SecondaryButton, FoodLoader } from '../../components';
import { daysLabel, rupees } from '../../utils';
import { Check } from '../../constants';
import { BUILD_STAGES, MIN_BUILD_MS, STAGE_MS, buildStage } from '../../logic';
import { colors, font, radius, space, type } from '../../theme';
import { useLayout } from '../../hooks';

/**
 * 02b · Building your plan — the moment between answering and seeing a week.
 *
 * The engine usually answers in under a second, but a blank jump from form
 * to result feels like nothing happened. This screen shows what the planner
 * is actually doing, stays up long enough to read, and turns any failure into
 * a calm retry instead of a dead end.
 */
export function BuildingScreen() {
  const { contentMax } = useLayout();
  const { draft, pantry, prices, setPlan, reset, back, sampleNext, markSample } = useApp();
  const celebrate = useCelebrate();
  const { notify } = useFeedback();
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<Plan | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const started = useRef(Date.now());

  // Read the answers once per attempt: a pantry that loads late must not
  // fire a second plan request.
  const inputs = useRef({ draft, pantry, prices });
  inputs.current = { draft, pantry, prices };

  const run = useCallback(async (isAlive: () => boolean) => {
    const { draft: d, pantry: p, prices: own } = inputs.current;
    if (!d) return;
    setError(null);
    setResult(null);
    started.current = Date.now();
    setElapsed(0);
    try {
      const plan = await api.createPlan({
        ...d,
        pantry: Object.keys(p).length > 0 ? p : undefined,
        price_overrides: Object.keys(own).length > 0 ? own : undefined,
      });
      if (isAlive()) setResult(plan);
    } catch (e) {
      if (isAlive()) setError(e);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void run(() => alive);
    return () => {
      alive = false;
    };
  }, [run, attempt]);

  // Tick the stage list along.
  useEffect(() => {
    if (error) return;
    const id = setInterval(() => setElapsed(Date.now() - started.current), 120);
    return () => clearInterval(id);
  }, [error, attempt]);

  const { index, complete } = buildStage(elapsed, !!result);

  // When everything is done, pause on "ready" for a beat, then open the week.
  useEffect(() => {
    if (!complete || !result) return;
    const id = setTimeout(() => {
      setPlan(result);
      if (sampleNext) markSample(result.id);
      reset({ name: 'week' });
      celebrate();
      notify(result.budget.fits_budget ? 'Your week is ready' : 'Your week is ready, a little over budget', result.budget.fits_budget ? 'success' : 'warning');
    }, 400);
    return () => clearTimeout(id);
  }, [complete, result, setPlan, reset, notify, sampleNext, markSample, celebrate]);

  if (!draft) {
    return (
      <View style={styles.root}>
        <ErrorState error={{ status: 400, message: 'We lost your answers. Please start the planner again.' }} onBack={back} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.root} testID="screen-building-error">
        <ErrorState error={error} context="plan" onRetry={() => setAttempt((a) => a + 1)} art={<Mascot mood="oops" size={110} />} />
        <View style={[styles.errorFoot, { maxWidth: contentMax - 80 }]}>
          <SecondaryButton title="Change my answers" onPress={back} tone="ink" />
        </View>
      </View>
    );
  }

  const progress = complete ? 100 : Math.min(94, Math.round((elapsed / MIN_BUILD_MS) * 100));

  return (
    <View style={styles.root} testID="screen-building" accessibilityLiveRegion="polite">
      <View style={[styles.inner, { maxWidth: contentMax - 80 }]}>
        <View style={styles.art}>
          <Mascot mood={complete ? 'cheer' : 'planning'} size={130} testID="building-mascot" />
          {!complete ? <FoodLoader size={84} /> : null}
        </View>

        <Text style={styles.title} accessibilityRole="header">
          {complete ? 'Your week is ready' : 'Cooking up your plan'}
        </Text>
        <Text style={styles.sub}>
          {rupees(draft.budget_inr)} for {daysLabel(draft.duration_days)}, {draft.adults + draft.children} {draft.adults + draft.children === 1 ? 'person' : 'people'}
        </Text>

        <ProgressBar value={progress} style={{ marginTop: space.xl }} />

        <View style={styles.stages}>
          {BUILD_STAGES.map((stage, i) => {
            const done = complete || i < index;
            const active = !complete && i === index;
            return (
              <FadeIn key={stage.key} delay={i * 60} style={styles.stage}>
                <View style={[styles.dot, done && styles.dotDone, active && styles.dotActive]}>
                  {done ? <Check size={13} color={colors.white} weight="bold" /> : active ? <View style={styles.activeCore} /> : null}
                </View>
                <Text style={[styles.stageText, done && styles.stageDone, active && styles.stageActive]}>{stage.label}</Text>
              </FadeIn>
            );
          })}
        </View>

        {elapsed > STAGE_MS * BUILD_STAGES.length + 6000 && !result ? (
          <Text style={styles.slow}>Still working. Big families and long plans take a little longer.</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  inner: { flex: 1, width: '100%', alignSelf: 'center', paddingHorizontal: space.gutter, justifyContent: 'center', paddingBottom: space.xxxl },
  art: { height: 210, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, marginBottom: space.lg },
  activeCore: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.white },
  title: { ...type.display, textAlign: 'center' },
  sub: { ...type.body, textAlign: 'center', marginTop: space.xs },
  stages: { marginTop: space.xl, gap: space.md },
  stage: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.teal, borderColor: colors.teal },
  dotActive: { backgroundColor: colors.red, borderColor: colors.red },
  stageText: { fontFamily: font.bodyMedium, fontSize: 15.5, color: colors.inkFaint, flex: 1 },
  stageDone: { color: colors.inkSoft },
  stageActive: { color: colors.ink, fontFamily: font.bodySemi },
  slow: { ...type.caption, textAlign: 'center', marginTop: space.xl, backgroundColor: colors.amberMist, padding: space.md, borderRadius: radius.md, overflow: 'hidden' },
  errorFoot: { paddingHorizontal: space.gutter, paddingBottom: space.xxl, width: '100%', alignSelf: 'center' },
});
