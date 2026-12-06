import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useApp } from '../../providers';
import { BowlPhoto, HeroSwoosh, Sparkle, Squiggle, Mascot, type Mood, PrimaryButton, Tap } from '../../components';
import { food, CalendarCheck, CookingPot, Fire, ListChecks, Receipt, Storefront, Timer, Wallet } from '../../constants';
import { useT } from '../../i18n';
import { writeJson, keys } from '../../services';
import { colors, font, radius, shadow, space, type } from '../../theme';

type PageKey = 1 | 2 | 3;
const PAGES: { n: PageKey; mood: Mood; icons: [React.ReactNode, React.ReactNode]; photo?: keyof typeof food }[] = [
  { n: 1, mood: 'wave', icons: [<Wallet size={18} color={colors.red} weight="bold" />, <CalendarCheck size={18} color={colors.red} weight="bold" />], photo: 'poha' },
  { n: 2, mood: 'grocery', icons: [<Storefront size={18} color={colors.red} weight="bold" />, <ListChecks size={18} color={colors.red} weight="bold" />] },
  { n: 3, mood: 'cooking', icons: [<Timer size={18} color={colors.red} weight="bold" />, <Fire size={18} color={colors.red} weight="bold" />] },
];

/**
 * 00 · Intro — shown once, on first launch. Three short pages where Tiffin Buddy
 * explains what the app does before asking a single question.
 */
export function IntroScreen() {
  const { reset } = useApp();
  const { t, display } = useT();
  const { width } = useWindowDimensions();
  const pageW = Math.min(width, 560);
  const [page, setPage] = useState(0);
  const scroller = useRef<{ scrollTo: (o: { x: number; animated?: boolean }) => void } | null>(null);
  /** While a button-driven scroll is landing, scroll events must not move the page index. */
  const landing = useRef<number | null>(null);

  const finish = () => {
    void writeJson(keys.seenIntro, true);
    reset({ name: 'welcome' });
  };

  const goTo = (i: number) => {
    const target = Math.max(0, Math.min(PAGES.length - 1, i));
    if (target === page) return; // no scroll would happen, so the lock would never clear
    landing.current = target;
    scroller.current?.scrollTo({ x: target * pageW, animated: true });
    setPage(target);
  };

  /** Swipes update the page; programmatic scrolls only clear the lock on arrival. */
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offset = e.nativeEvent.contentOffset.x;
    if (landing.current !== null) {
      if (Math.abs(offset - landing.current * pageW) < 2) landing.current = null;
      return;
    }
    const i = Math.round(offset / pageW);
    setPage((p) => (p === i ? p : i));
  };

  const last = page === PAGES.length - 1;

  return (
    <View style={styles.root} testID="screen-intro">
      <View style={[styles.header, { width: pageW }]}>
        <Text style={styles.step}>
          {t('intro.step', { n: page + 1, total: PAGES.length })}
        </Text>
        {!last ? (
          <Tap onPress={finish} accessibilityRole="button" accessibilityLabel="Skip the intro" style={styles.skip} testID="intro-skip">
            <Text style={styles.skipText}>{t('intro.skip')}</Text>
          </Tap>
        ) : (
          <View style={styles.skip} />
        )}
      </View>

      <ScrollView
        ref={scroller as never}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        style={{ width: pageW, alignSelf: 'center', flex: 1 }}
        contentContainerStyle={{ alignItems: 'center' }}
        onScroll={onScroll}
        scrollEventThrottle={32}
      >
        {PAGES.map((p, i) => (
          <View key={p.n} style={[styles.page, { width: pageW }]} accessibilityElementsHidden={i !== page} importantForAccessibility={i === page ? 'auto' : 'no-hide-descendants'}>
            <View style={styles.art}>
              <HeroSwoosh color={i === 1 ? colors.amberSoft : colors.tealSoft} style={{ top: 30, left: 10, right: 10, bottom: 10 }} />
              <Mascot mood={p.mood} size={136} still={i !== page} />
              {p.photo ? <BowlPhoto source={food[p.photo]} size={78} style={styles.photo} /> : null}
              {i === 1 ? (
                <View style={styles.receipt}>
                  <Receipt size={18} color={colors.tealDark} weight="bold" />
                  <Text style={styles.receiptText}>Atta 2 kg  ·  ₹84</Text>
                </View>
              ) : null}
              {i === 2 ? (
                <View style={[styles.receipt, { left: undefined, right: 18 }]}>
                  <CookingPot size={18} color={colors.tealDark} weight="bold" />
                  <Text style={styles.receiptText}>Step 2 of 5</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.titleRow}>
              <Text style={[styles.title, { fontFamily: display }]} accessibilityRole="header">
                {t(`intro.${p.n}.title`)}
              </Text>
              {i === 0 ? <Sparkle size={22} style={{ marginLeft: 6, marginTop: -6 }} /> : null}
            </View>
            <Squiggle width={120} style={{ marginTop: 2 }} />
            <Text style={styles.body}>{t(`intro.${p.n}.body`)}</Text>
            <View style={styles.points}>
              {(['a', 'b'] as const).map((k, j) => (
                <View key={k} style={styles.point}>
                  {p.icons[j]}
                  <Text style={styles.pointText}>{t(`intro.${p.n}.${k}`)}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.bottom, { width: pageW }]}>
        <View style={styles.dots} accessibilityLabel={`Page ${page + 1} of ${PAGES.length}`}>
          {PAGES.map((_, i) => (
            <Tap key={i} onPress={() => goTo(i)} accessibilityLabel={`Go to page ${i + 1}`} hitSlop={8} scaleTo={0.8}>
              <View style={[styles.dot, i === page && styles.dotOn]} />
            </Tap>
          ))}
        </View>
        <PrimaryButton title={last ? t('intro.start') : t('intro.next')} onPress={() => (last ? finish() : goTo(page + 1))} style={styles.cta} testID={last ? 'intro-start' : 'intro-next'} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper, alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.gutter, paddingTop: space.md },
  step: { fontFamily: font.bodySemi, fontSize: 14, color: colors.inkFaint },
  skip: { minHeight: 44, minWidth: 56, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { fontFamily: font.bodyBold, fontSize: 15.5, color: colors.inkSoft },

  page: { paddingHorizontal: space.gutter },
  art: { height: 260, alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
  photo: { position: 'absolute', left: 22, bottom: 14 },
  receipt: {
    position: 'absolute',
    left: 18,
    bottom: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    ...shadow.soft,
  },
  receiptText: { fontFamily: font.bodyBold, fontSize: 13.5, color: colors.ink },

  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  title: { ...type.display, fontSize: 32, lineHeight: 38, flexShrink: 1 },
  body: { fontFamily: font.body, fontSize: 17, lineHeight: 25, color: colors.inkSoft, marginTop: space.md },
  points: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg },
  point: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.redMist, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 7 },
  pointText: { fontFamily: font.bodySemi, fontSize: 14, color: colors.ink },

  bottom: { paddingHorizontal: space.gutter, paddingBottom: space.xl, gap: space.lg },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.line },
  dotOn: { width: 24, backgroundColor: colors.red },
  cta: { alignSelf: 'stretch' },
});
