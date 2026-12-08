import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp, useAuth, useBusy } from '../../providers';
import { BowlPhoto, CheckCloth, Sprig, FadeIn, Flick, HeroSwoosh, Sparkle, Squiggle, PrimaryButton, Tap, Mascot, Wordmark } from '../../components';
import { useT } from '../../i18n';
import { food, CookingPot, NotePencil, ShoppingCart } from '../../constants';
import { displayName } from '../../utils';
import { colors, font, shadow, space, type } from '../../theme';
import { useLayout } from '../../hooks';

/**
 * 01 · Welcome — "Good food. Within budget."
 * The promise, a three-step preview of the journey, and one clear action.
 * If a week is already open, the main action takes you straight back to it.
 */
export function WelcomeScreen() {
  const { user } = useAuth();
  const { plan, restoringPlan, go, tab, buildSample } = useApp();
  useBusy(restoringPlan, 'Opening your week…');
  const { t, lang, setLang, display } = useT();
  const first = displayName(user?.email).split(' ')[0];
  // Tablets and the web: same layout, a wider column, everything a size up,
  // and the whole page centred so the button is not stranded at the bottom.
  const { isPhone, contentMax, s } = useLayout();
  const big = isPhone
    ? null
    : {
        inner: { maxWidth: contentMax, paddingHorizontal: s(space.gutter), justifyContent: 'center' as const, paddingVertical: space.xxl },
        headline: { fontSize: s(type.hero.fontSize), lineHeight: s(type.hero.lineHeight) },
        sub: { fontSize: s(17), lineHeight: s(24) },
        hero: { height: s(270) },
        hello: { maxWidth: s(200) },
        helloText: { fontSize: s(14.5) },
        actions: { marginTop: space.xxl },
        linkText: { fontSize: s(16) },
      };
  const head = [styles.headline, big?.headline, lang === 'hi' && { fontFamily: display, fontSize: s(44), lineHeight: s(56) }];

  return (
    <View style={styles.root} testID="screen-welcome">
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} bounces={false}>
        <View style={[styles.inner, big?.inner]}>
          {/* Brand + language */}
          <View style={styles.header}>
            <Wordmark size={s(36)} />
            <View style={styles.lang} accessibilityRole="radiogroup" accessibilityLabel="Language">
              <LangOption label="English" on={lang === 'en'} onPress={() => setLang('en')} testID="lang-en" />
              <Text style={styles.langDivider}>|</Text>
              <LangOption label="हिंदी" on={lang === 'hi'} onPress={() => setLang('hi')} testID="lang-hi" />
            </View>
          </View>

          {/* Headline */}
          <FadeIn style={styles.copy}>
            <View style={styles.headRow}>
              <Text style={head} accessibilityRole="header">
                {t('welcome.h1')}
              </Text>
              <Sparkle size={s(28)} style={{ marginLeft: 10, marginTop: -4 }} />
            </View>
            <Text style={head}>{t('welcome.h2')}</Text>
            <Squiggle width={s(150)} double style={{ marginTop: 2 }} />
            <Text style={[styles.sub, big?.sub]}>{t('welcome.sub')}</Text>
          </FadeIn>

          {/* Hero illustration */}
          <FadeIn delay={120} style={[styles.hero, big?.hero]}>
            <HeroSwoosh style={{ top: 18, left: 10, right: -space.gutter, bottom: 10 }} />
            <Flick style={{ left: 6, top: s(48) }} size={s(32)} />
            <View style={styles.carrier} pointerEvents="none">
              <View style={[styles.hello, big?.hello]}>
                <Text style={[styles.helloText, big?.helloText]}>
                  {user ? t('welcome.hello.back', { name: first }) : plan ? t('welcome.hello.plan') : t('welcome.hello.new')}
                </Text>
                <View style={styles.helloTail} />
              </View>
              <Mascot mood={plan ? 'cheer' : 'wave'} size={s(118)} testID="mascot" />
            </View>
            <CheckCloth width={s(124)} style={styles.cloth} />
            <View style={styles.bowl}>
              <BowlPhoto source={food.poha} size={s(120)} />
            </View>
            <Sprig size={s(66)} rotate="-28deg" style={styles.sprig} />
          </FadeIn>

          {/* The journey in three steps */}
          <FadeIn delay={220} style={styles.steps}>
            <Step n={1} icon={<NotePencil size={s(18)} color={colors.red} weight="bold" />} label={t('welcome.plan')} s={s} />
            <View style={[styles.stepLine, { width: s(34) }]} />
            <Step n={2} icon={<ShoppingCart size={s(18)} color={colors.red} weight="bold" />} label={t('welcome.shop')} s={s} />
            <View style={[styles.stepLine, { width: s(34) }]} />
            <Step n={3} icon={<CookingPot size={s(18)} color={colors.red} weight="bold" />} label={t('welcome.cook')} s={s} />
          </FadeIn>

          {/* Actions */}
          <View style={[styles.actions, big?.actions]}>
            {restoringPlan ? (
              <View style={styles.restoring} />
            ) : plan ? (
              <>
                <PrimaryButton title={t('welcome.open')} onPress={() => tab('week')} style={styles.cta} testID="open-week" />
                <Tap onPress={() => go({ name: 'planner' })} style={styles.link} accessibilityRole="link" accessibilityLabel={t('welcome.new')}>
                  <Text style={[styles.linkText, big?.linkText]}>{t('welcome.new')}</Text>
                  <Squiggle width={s(110)} style={{ alignSelf: 'center' }} />
                </Tap>
              </>
            ) : (
              <>
                <PrimaryButton title={t('welcome.make')} onPress={() => go({ name: 'planner' })} style={styles.cta} testID="make-plan" />
                <View style={styles.linkPair}>
                  <Tap onPress={buildSample} style={styles.link} accessibilityRole="link" accessibilityLabel={t('welcome.sample')} testID="sample-week">
                    <Text style={[styles.linkText, big?.linkText]}>{t('welcome.sample')}</Text>
                    <Squiggle width={s(120)} style={{ alignSelf: 'center', marginTop: 1 }} />
                  </Tap>
                  <Text style={styles.dot}>·</Text>
                  <Tap
                    onPress={() => (user ? tab('profile') : go({ name: 'signin', reason: 'history' }))}
                    style={styles.link}
                    accessibilityRole="link"
                    accessibilityLabel={user ? 'Open your profile' : 'Sign in'}
                  >
                    <Text style={[styles.linkText, big?.linkText]}>{user ? t('welcome.plans', { name: first }) : t('welcome.signin')}</Text>
                    <Squiggle width={s(user ? 120 : 56)} style={{ alignSelf: 'center', marginTop: 1 }} />
                  </Tap>
                </View>
              </>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function LangOption({ label, on, onPress, testID }: { label: string; on: boolean; onPress: () => void; testID: string }) {
  const { s } = useLayout();
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={label} testID={testID}>
      <Text style={[styles.langText, on && styles.langOn, { fontSize: s(14) }]}>{label}</Text>
      {on ? <Squiggle width={s(label.length > 5 ? 52 : 36)} style={{ alignSelf: 'center' }} /> : <View style={{ height: 6 }} />}
    </Pressable>
  );
}

function Step({ n, icon, label, s }: { n: number; icon: React.ReactNode; label: string; s: (n: number) => number }) {
  const d = s(38);
  return (
    <View style={[styles.step, { width: s(64) }]} accessibilityLabel={`Step ${n}: ${label}`}>
      <View style={[styles.stepIcon, { width: d, height: d, borderRadius: d / 2 }]}>{icon}</View>
      <Text style={[styles.stepLabel, { fontSize: s(13) }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper, overflow: 'hidden' },
  scroll: { flexGrow: 1 },
  inner: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: space.gutter, paddingBottom: space.lg },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.lg },
  lang: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  langText: { fontFamily: font.bodyMedium, fontSize: 14, color: colors.inkSoft },
  langOn: { fontFamily: font.bodyBold, color: colors.ink },
  langDivider: { fontFamily: font.body, fontSize: 14, color: colors.inkFaint, marginHorizontal: 4 },

  copy: { marginTop: space.xxl },
  headRow: { flexDirection: 'row', alignItems: 'flex-start' },
  headline: { ...type.hero },
  sub: { fontFamily: font.bodyMedium, fontSize: 17, lineHeight: 24, color: colors.ink, marginTop: space.lg },

  hero: { height: 270, marginTop: space.sm, marginHorizontal: -space.gutter },
  carrier: { position: 'absolute', right: 26, top: -6, alignItems: 'center' },
  hello: { backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: space.md, paddingVertical: 8, marginBottom: 4, maxWidth: 200, ...shadow.soft },
  helloText: { fontFamily: font.bodyBold, fontSize: 14.5, color: colors.ink, textAlign: 'center' },
  helloTail: { position: 'absolute', bottom: -5, left: '50%', marginLeft: -6, width: 12, height: 12, backgroundColor: colors.white, transform: [{ rotate: '45deg' }] },
  cloth: { position: 'absolute', right: -6, bottom: 0 },
  bowl: { position: 'absolute', left: 50, bottom: 8 },
  sprig: { position: 'absolute', left: 8, bottom: 4 },

  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: space.lg, gap: space.sm },
  step: { alignItems: 'center', gap: 4, width: 64 },
  stepIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.redMist, alignItems: 'center', justifyContent: 'center' },
  stepLabel: { fontFamily: font.bodySemi, fontSize: 13, color: colors.ink },
  stepLine: { width: 34, height: 2, borderRadius: 1, backgroundColor: colors.line, marginBottom: 20 },

  actions: { gap: space.sm, marginTop: 'auto', paddingTop: space.xl },
  cta: { alignSelf: 'stretch' },
  link: { alignSelf: 'center', paddingVertical: space.sm, minHeight: 44, justifyContent: 'center' },
  linkPair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, flexWrap: 'wrap' },
  dot: { fontFamily: font.bodyBold, fontSize: 16, color: colors.inkFaint },
  linkText: { fontFamily: font.bodyBold, fontSize: 16, color: colors.ink, textAlign: 'center' },
  restoring: { height: 98, alignItems: 'center', justifyContent: 'center', gap: space.sm },
});
