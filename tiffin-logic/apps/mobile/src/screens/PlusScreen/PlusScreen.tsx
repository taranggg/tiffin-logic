import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api, type BillingCatalog, type BillingPeriod, type PlusFeature } from '../../api';
import { useApp, useAuth, useBusy, useCelebrate, useFeedback, usePlus } from '../../providers';
import { Above, BrushShape, ErrorNote, FadeIn, PrimaryButton, Screen, SecondaryButton, Sparkle, Tap, Title, TopBar } from '../../components';
import { CalendarPlus, ChatCircleDots, Check, Crown, InfinityGlyph, Jar, Lock, SpeakerHigh, UsersThree } from '../../constants';
import { colors, font, radius, shadow, space, type } from '../../theme';

const FEATURE_ICON: Record<PlusFeature, typeof Crown> = {
  ai_more: ChatCircleDots,
  fridge_replan: Jar,
  long_plans: CalendarPlus,
  unlimited_history: InfinityGlyph,
  household: UsersThree,
  voice_replies: SpeakerHigh,
};

const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * 10 · Tiffin Logic Plus — what it unlocks, what it costs, and the way in.
 * Opened from the profile, from any lock, or by asking the assistant. `feature`
 * is the lock that brought you here; it is shown first.
 */
export function PlusScreen({ feature }: { feature?: PlusFeature }) {
  const { back, go } = useApp();
  const { user } = useAuth();
  const plus = usePlus();
  const { notify } = useFeedback();
  const celebrate = useCelebrate();
  const [catalog, setCatalog] = useState<BillingCatalog | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [period, setPeriod] = useState<BillingPeriod>('yearly');
  const [paying, setPaying] = useState(false);
  useBusy(!catalog && !error, 'Loading Plus…');

  useEffect(() => {
    let alive = true;
    setError(null);
    api
      .billingPlans()
      .then((c) => alive && setCatalog(c))
      .catch((e) => alive && setError(e));
    return () => {
      alive = false;
    };
  }, [attempt]);

  const buy = async () => {
    if (!user) return go({ name: 'signin', reason: 'save' });
    setPaying(true);
    try {
      plus.adopt(await api.checkout(period));
      celebrate();
      notify('Welcome to Plus. Everything is unlocked.', 'success');
    } catch (e) {
      setError(e);
    } finally {
      setPaying(false);
    }
  };

  const cancel = async () => {
    setPaying(true);
    try {
      plus.adopt(await api.cancelPlus());
      notify('Plus is off. You are back on the free plan.', 'info');
    } catch (e) {
      setError(e);
    } finally {
      setPaying(false);
    }
  };

  // The lock that sent you here goes first.
  const features = catalog ? [...catalog.features].sort((a, b) => (a.id === feature ? -1 : b.id === feature ? 1 : 0)) : [];
  const ent = plus.entitlements;

  return (
    <Screen testID="screen-plus">
      <TopBar onBack={back} />
      <View style={styles.hero}>
        <BrushShape color={colors.amberSoft} variant={1} />
        <Sparkle size={24} style={{ position: 'absolute', right: 18, top: -8 }} />
        <Above>
          <Crown size={46} color={colors.amber} weight="fill" />
        </Above>
        <Title sub={plus.isPlus ? 'Everything is unlocked. Thank you for supporting Tiffin Logic.' : 'Plan more, waste less, cook hands-free.'} style={{ marginBottom: 0 }}>
          {plus.isPlus ? 'You have Plus' : 'Tiffin Logic Plus'}
        </Title>
      </View>

      {error ? <ErrorNote error={error} context="generic" onRetry={() => setAttempt((a) => a + 1)} /> : null}

      {features.map((f, i) => {
        const Icon = FEATURE_ICON[f.id];
        const unlocked = plus.has(f.id);
        return (
          <FadeIn key={f.id} delay={i * 40}>
            <View style={[styles.feature, f.id === feature && !unlocked && styles.featureFocus]} testID={`plus-feature-${f.id}`}>
              <View style={styles.featureIcon}>
                <Icon size={22} color={colors.tealDark} weight="fill" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.featureTitle}>{f.title}</Text>
                <Text style={styles.featureBody}>{f.body}</Text>
              </View>
              {unlocked ? <Check size={20} color={colors.tealDark} weight="bold" /> : <Lock size={18} color={colors.inkFaint} weight="bold" />}
            </View>
          </FadeIn>
        );
      })}

      {ent && !plus.isPlus ? (
        <Text style={styles.freeNote}>
          On the free plan: {ent.limits.ai_daily} assistant requests a day, plans up to {ent.limits.max_days} days, {ent.limits.saved_plans} saved weeks.
        </Text>
      ) : null}

      {plus.isPlus ? (
        <View style={styles.active}>
          <Text style={styles.activeText}>
            {ent?.renews_at ? `Plus runs until ${longDate(ent.renews_at)}.` : 'Plus is active.'}
            {ent?.store === 'test' ? ' (Test purchase: no money was taken.)' : ''}
          </Text>
          {ent?.store === 'test' ? (
            <SecondaryButton title="End Plus (test)" tone="red" compact loading={paying} onPress={() => void cancel()} testID="plus-cancel" />
          ) : null}
        </View>
      ) : catalog ? (
        <>
          <View style={styles.periods} accessibilityRole="radiogroup" accessibilityLabel="Billing period">
            {(['monthly', 'yearly'] as const).map((p) => {
              const on = period === p;
              const price = catalog.prices[p];
              const perMonth = Math.round(catalog.prices.yearly.price_inr / 12);
              return (
                <Tap
                  key={p}
                  onPress={() => setPeriod(p)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, selected: on }}
                  style={[styles.period, on && styles.periodOn]}
                  scaleTo={0.97}
                  testID={`plus-${p}`}
                >
                  <Text style={styles.periodName}>{p === 'monthly' ? 'Monthly' : 'Yearly'}</Text>
                  <Text style={styles.periodPrice}>{price.label}</Text>
                  {p === 'yearly' ? <Text style={styles.periodSave}>About ₹{perMonth} a month</Text> : <Text style={styles.periodSave}>Cancel any time</Text>}
                </Tap>
              );
            })}
          </View>
          <PrimaryButton
            title={user ? `Get Plus · ${catalog.prices[period].label}` : 'Sign in to get Plus'}
            onPress={() => void buy()}
            loading={paying}
            testID="plus-buy"
            style={{ marginTop: space.lg }}
          />
          {catalog.test_payments ? (
            <Text style={styles.testNote}>Test mode: payments are simulated and no money is taken.</Text>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'flex-start', gap: space.sm, paddingVertical: space.lg, paddingHorizontal: space.md, marginBottom: space.lg },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.md, borderRadius: radius.md, marginBottom: space.sm, backgroundColor: colors.surface, ...shadow.soft },
  featureFocus: { borderWidth: 2, borderColor: colors.amber },
  featureIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.tealMist, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { fontFamily: font.bodyBold, fontSize: 15.5, color: colors.ink },
  featureBody: { ...type.small, marginTop: 1 },
  freeNote: { ...type.caption, marginTop: space.sm },
  periods: { flexDirection: 'row', gap: space.md, marginTop: space.xl },
  period: { flex: 1, borderRadius: radius.md, borderWidth: 2, borderColor: colors.line, padding: space.md, backgroundColor: colors.surface, gap: 2 },
  periodOn: { borderColor: colors.teal, backgroundColor: colors.tealMist },
  periodName: { fontFamily: font.bodySemi, fontSize: 14, color: colors.inkSoft },
  periodPrice: { fontFamily: font.displayBold, fontSize: 19, color: colors.ink },
  periodSave: { ...type.caption, color: colors.tealDark },
  testNote: { ...type.caption, textAlign: 'center', marginTop: space.md },
  active: { marginTop: space.xl, gap: space.md, backgroundColor: colors.tealMist, borderRadius: radius.md, padding: space.lg },
  activeText: { ...type.bodyStrong },
});
