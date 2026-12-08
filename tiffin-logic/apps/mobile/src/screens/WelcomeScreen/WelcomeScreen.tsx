import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp, useAuth, useBusy } from '../../providers';
import {
  BowlPhoto,
  CheckCloth,
  Sprig,
  FadeIn,
  Flick,
  HeroSwoosh,
  Sparkle,
  Squiggle,
  PrimaryButton,
  Tap,
  Mascot,
  Wordmark,
} from '../../components';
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
  // Phones: one tall column. Tablets: the same column, centred on the page.
  // Wide screens: a landing page, the promise and actions on the left and
  // the illustration given room on the right.
  const { isPhone, split, gutter } = useLayout();
  const head = [styles.headline, lang === 'hi' && { fontFamily: display, fontSize: 44, lineHeight: 56 }];

  const header = (
    <View style={styles.header}>
      <Wordmark size={36} />
      <View style={styles.lang} accessibilityRole="radiogroup" accessibilityLabel="Language">
        <LangOption label="English" on={lang === 'en'} onPress={() => setLang('en')} testID="lang-en" />
        <Text style={styles.langDivider}>|</Text>
        <LangOption label="हिंदी" on={lang === 'hi'} onPress={() => setLang('hi')} testID="lang-hi" />
      </View>
    </View>
  );

  const copy = (
    <FadeIn style={split ? styles.copyWide : styles.copy}>
      <View style={styles.headRow}>
        <Text style={[head, split && styles.headlineWide]} accessibilityRole="header">
          {t('welcome.h1')}
        </Text>
        <Sparkle size={28} style={{ marginLeft: 10, marginTop: -4 }} />
      </View>
      <Text style={[head, split && styles.headlineWide]}>{t('welcome.h2')}</Text>
      <Squiggle width={split ? 190 : 150} double style={{ marginTop: 2 }} />
      <Text style={[styles.sub, split && styles.subWide]}>{t('welcome.sub')}</Text>
    </FadeIn>
  );

  const hello = user
    ? t('welcome.hello.back', { name: first })
    : plan
      ? t('welcome.hello.plan')
      : t('welcome.hello.new');
  const hero = split ? (
    <FadeIn delay={120} style={styles.heroWide}>
      <HeroSwoosh style={{ top: 40, left: 0, right: 0, bottom: 30 }} />
      <Flick style={{ left: 24, top: 90 }} size={40} />
      <View style={styles.carrierWide} pointerEvents="none">
        <View style={styles.hello}>
          <Text style={styles.helloText}>{hello}</Text>
          <View style={styles.helloTail} />
        </View>
        <Mascot mood={plan ? 'cheer' : 'wave'} size={170} testID="mascot" />
      </View>
      <CheckCloth width={180} style={styles.clothWide} />
      <View style={styles.bowlWide}>
        <BowlPhoto source={food.poha} size={190} />
      </View>
      <Sprig size={96} rotate="-28deg" style={styles.sprigWide} />
    </FadeIn>
  ) : (
    <FadeIn delay={120} style={styles.hero}>
      <HeroSwoosh style={{ top: 18, left: 10, right: -space.gutter, bottom: 10 }} />
      <Flick style={{ left: 6, top: 48 }} size={32} />
      <View style={styles.carrier} pointerEvents="none">
        <View style={styles.hello}>
          <Text style={styles.helloText}>{hello}</Text>
          <View style={styles.helloTail} />
        </View>
        <Mascot mood={plan ? 'cheer' : 'wave'} size={118} testID="mascot" />
      </View>
      <CheckCloth width={124} style={styles.cloth} />
      <View style={styles.bowl}>
        <BowlPhoto source={food.poha} size={120} />
      </View>
      <Sprig size={66} rotate="-28deg" style={styles.sprig} />
    </FadeIn>
  );

  const steps = (
    <FadeIn delay={220} style={[styles.steps, split && styles.stepsWide]}>
      <Step n={1} icon={<NotePencil size={18} color={colors.red} weight="bold" />} label={t('welcome.plan')} />
      <View style={styles.stepLine} />
      <Step n={2} icon={<ShoppingCart size={18} color={colors.red} weight="bold" />} label={t('welcome.shop')} />
      <View style={styles.stepLine} />
      <Step n={3} icon={<CookingPot size={18} color={colors.red} weight="bold" />} label={t('welcome.cook')} />
    </FadeIn>
  );

  const actions = (
    <View style={split ? styles.actionsWide : [styles.actions, !isPhone && styles.actionsTablet]}>
      {restoringPlan ? (
        <View style={styles.restoring} />
      ) : plan ? (
        <>
          <PrimaryButton title={t('welcome.open')} onPress={() => tab('week')} style={styles.cta} testID="open-week" />
          <Tap
            onPress={() => go({ name: 'planner' })}
            style={[styles.link, split && styles.linkWide]}
            accessibilityRole="link"
            accessibilityLabel={t('welcome.new')}
          >
            <Text style={styles.linkText}>{t('welcome.new')}</Text>
            <Squiggle width={110} style={{ alignSelf: 'center' }} />
          </Tap>
        </>
      ) : (
        <>
          <PrimaryButton
            title={t('welcome.make')}
            onPress={() => go({ name: 'planner' })}
            style={styles.cta}
            testID="make-plan"
          />
          <View style={[styles.linkPair, split && styles.linkPairWide]}>
            <Tap
              onPress={buildSample}
              style={styles.link}
              accessibilityRole="link"
              accessibilityLabel={t('welcome.sample')}
              testID="sample-week"
            >
              <Text style={styles.linkText}>{t('welcome.sample')}</Text>
              <Squiggle width={120} style={{ alignSelf: 'center', marginTop: 1 }} />
            </Tap>
            <Text style={styles.dot}>·</Text>
            <Tap
              onPress={() => (user ? tab('profile') : go({ name: 'signin', reason: 'history' }))}
              style={styles.link}
              accessibilityRole="link"
              accessibilityLabel={user ? 'Open your profile' : 'Sign in'}
            >
              <Text style={styles.linkText}>{user ? t('welcome.plans', { name: first }) : t('welcome.signin')}</Text>
              <Squiggle width={user ? 120 : 56} style={{ alignSelf: 'center', marginTop: 1 }} />
            </Tap>
          </View>
        </>
      )}
    </View>
  );

  return (
    <View style={styles.root} testID="screen-welcome">
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} bounces={false}>
        {split ? (
          <View style={[styles.innerWide, { paddingHorizontal: gutter }]}>
            {header}
            <View style={styles.wideRow}>
              <View style={styles.wideCopy}>
                {copy}
                {steps}
                {actions}
              </View>
              <View style={styles.wideArt}>{hero}</View>
            </View>
          </View>
        ) : (
          <View style={[styles.inner, !isPhone && styles.innerTablet]}>
            {header}
            {copy}
            {hero}
            {steps}
            {actions}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function LangOption({
  label,
  on,
  onPress,
  testID,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="radio"
      accessibilityState={{ checked: on, selected: on }}
      accessibilityLabel={label}
      testID={testID}
    >
      <Text style={[styles.langText, on && styles.langOn]}>{label}</Text>
      {on ? (
        <Squiggle width={label.length > 5 ? 52 : 36} style={{ alignSelf: 'center' }} />
      ) : (
        <View style={{ height: 6 }} />
      )}
    </Pressable>
  );
}

function Step({ n, icon, label }: { n: number; icon: React.ReactNode; label: string }) {
  return (
    <View style={styles.step} accessibilityLabel={`Step ${n}: ${label}`}>
      <View style={styles.stepIcon}>{icon}</View>
      <Text style={styles.stepLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper, overflow: 'hidden' },
  scroll: { flexGrow: 1 },
  inner: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: space.gutter,
    paddingBottom: space.lg,
  },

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
  hello: {
    backgroundColor: colors.white,
    borderRadius: 16,
    paddingHorizontal: space.md,
    paddingVertical: 8,
    marginBottom: 4,
    maxWidth: 200,
    ...shadow.soft,
  },
  helloText: { fontFamily: font.bodyBold, fontSize: 14.5, color: colors.ink, textAlign: 'center' },
  helloTail: {
    position: 'absolute',
    bottom: -5,
    left: '50%',
    marginLeft: -6,
    width: 12,
    height: 12,
    backgroundColor: colors.white,
    transform: [{ rotate: '45deg' }],
  },
  cloth: { position: 'absolute', right: -6, bottom: 0 },
  bowl: { position: 'absolute', left: 50, bottom: 8 },
  sprig: { position: 'absolute', left: 8, bottom: 4 },

  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: space.lg, gap: space.sm },
  step: { alignItems: 'center', gap: 4, width: 64 },
  stepIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.redMist,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontFamily: font.bodySemi, fontSize: 13, color: colors.ink },
  stepLine: { width: 34, height: 2, borderRadius: 1, backgroundColor: colors.line, marginBottom: 20 },

  actions: { gap: space.sm, marginTop: 'auto', paddingTop: space.xl },
  cta: { alignSelf: 'stretch' },
  link: { alignSelf: 'center', paddingVertical: space.sm, minHeight: 44, justifyContent: 'center' },
  linkPair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md, flexWrap: 'wrap' },
  dot: { fontFamily: font.bodyBold, fontSize: 16, color: colors.inkFaint },
  linkText: { fontFamily: font.bodyBold, fontSize: 16, color: colors.ink, textAlign: 'center' },
  restoring: { height: 98, alignItems: 'center', justifyContent: 'center', gap: space.sm },

  // Tablet: the phone column, centred on the page rather than pinned to the top.
  innerTablet: { maxWidth: 560, justifyContent: 'center', paddingVertical: space.xxl },
  actionsTablet: { marginTop: space.xxl },

  // Wide: a landing page in two halves.
  innerWide: { flex: 1, width: '100%', maxWidth: 1160, alignSelf: 'center', paddingBottom: space.xxl },
  wideRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xxxl, paddingVertical: space.xxl },
  wideCopy: { flex: 1, maxWidth: 500 },
  wideArt: { flex: 1.1, minWidth: 0 },
  copyWide: {},
  headlineWide: { fontSize: 56, lineHeight: 62, letterSpacing: -1.2 },
  subWide: { fontSize: 19, lineHeight: 28, maxWidth: 440, marginTop: space.xl },
  stepsWide: { justifyContent: 'flex-start', marginTop: space.xxl, marginLeft: -12 },
  actionsWide: { marginTop: space.xxl, gap: space.sm, maxWidth: 380 },
  linkWide: { alignSelf: 'flex-start' },
  linkPairWide: { justifyContent: 'flex-start' },
  heroWide: { height: 460 },
  carrierWide: { position: 'absolute', right: 40, top: 0, alignItems: 'center' },
  clothWide: { position: 'absolute', right: 10, bottom: 10 },
  bowlWide: { position: 'absolute', left: 80, bottom: 26 },
  sprigWide: { position: 'absolute', left: 20, bottom: 14 },
});
