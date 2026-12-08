import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

type RNView = React.ComponentRef<typeof View>;
const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
import { BlurView } from 'expo-blur';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { TabName } from '../../../logic';
import { CalendarBlank, ChatCircleDots, Jar, ShoppingCart, User } from '../../../constants';
import { colors, font } from '../../../theme';
import { haptic } from '../../../services';
import { useT } from '../../../i18n';
import { useReducedMotion } from '../../../hooks';

/** The five tabs, shared by the phone tab bar and the side navigation. */
export const TAB_ITEMS: Array<{ tab: TabName; label: string; Icon: typeof CalendarBlank }> = [
  { tab: 'week', label: 'Week', Icon: CalendarBlank },
  { tab: 'grocery', label: 'Shop', Icon: ShoppingCart },
  { tab: 'chat', label: 'Chat', Icon: ChatCircleDots },
  { tab: 'pantry', label: 'Pantry', Icon: Jar },
  { tab: 'profile', label: 'Me', Icon: User },
];

/** Height of the glass pill itself. */
export const TAB_BAR_HEIGHT = 64;
const GAP = 10; // pill → screen edge (bottom), and the breathing room above it
/** How much of the screen bottom the floating bar covers: content and footers stay clear of it. */
export const TAB_BAR_SPACE = TAB_BAR_HEIGHT + GAP * 2;

const TabSpace = createContext(0);
/** Bottom space a screen must leave for the floating tab bar (0 when there is none). */
export const useTabBarSpace = () => useContext(TabSpace);
export const TabBarSpaceProvider = TabSpace.Provider;

const MAG = 0.22; // how much an icon grows under the lens
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * The five places you live in once a plan exists — a floating pane of frosted
 * glass. A clear glass lens sits on the current tab and slides (with a little
 * liquid stretch) to the next one; icons swell as the lens passes over them.
 * Drag along the bar to scrub the lens across tabs, let go to open one.
 *
 * `blurTarget` is the content behind the bar: Android blurs only what sits in
 * a BlurTargetView, so the Shell wraps the screen in one and hands it over.
 */
export function TabBar({
  active,
  onTab,
  badges,
  blurTarget,
}: {
  active: TabName | null;
  onTab: (tab: TabName) => void;
  badges?: Partial<Record<TabName, number>>;
  blurTarget?: React.RefObject<RNView | null>;
}) {
  const { t } = useT();
  const reduced = useReducedMotion();
  const activeIndex = Math.max(0, TAB_ITEMS.findIndex((i) => i.tab === active));

  const [width, setWidth] = useState(0);
  const itemW = width / TAB_ITEMS.length;
  const barRef = useRef<RNView>(null);
  const barX = useRef(0);

  // pos: the lens centre in tab units (0..4). lift: finger down (lens swells).
  // stretch: the jelly squash while the lens travels.
  const pos = useRef(new Animated.Value(activeIndex)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const stretch = useRef(new Animated.Value(0)).current;
  const dragging = useRef(false);
  const hovered = useRef(activeIndex);

  const slideTo = (i: number) => {
    if (reduced) {
      pos.setValue(i);
      return;
    }
    Animated.spring(pos, { toValue: i, useNativeDriver: false, speed: 14, bounciness: 7 }).start();
    stretch.setValue(0);
    Animated.sequence([
      Animated.timing(stretch, { toValue: 1, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.spring(stretch, { toValue: 0, useNativeDriver: false, speed: 10, bounciness: 12 }),
    ]).start();
  };
  const setLift = (on: boolean) => {
    if (reduced) return;
    Animated.spring(lift, { toValue: on ? 1 : 0, useNativeDriver: false, speed: 22, bounciness: on ? 4 : 10 }).start();
  };

  useEffect(() => {
    if (!dragging.current) slideTo(activeIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  const latest = useRef({ itemW, activeIndex, onTab });
  latest.current = { itemW, activeIndex, onTab };

  const pan = useMemo(
    () =>
      PanResponder.create({
        // Taps stay with the tab buttons; a sideways drag takes over and scrubs.
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          dragging.current = true;
          barRef.current?.measureInWindow((x: number) => (barX.current = x));
          setLift(true);
        },
        onPanResponderMove: (_, g) => {
          const w = latest.current.itemW;
          if (!w) return;
          const p = clamp((g.moveX - barX.current) / w - 0.5, 0, TAB_ITEMS.length - 1);
          pos.setValue(p);
          const near = Math.round(p);
          if (near !== hovered.current) {
            hovered.current = near;
            haptic.select();
          }
        },
        onPanResponderRelease: () => {
          dragging.current = false;
          setLift(false);
          const i = hovered.current;
          slideTo(i);
          if (i !== latest.current.activeIndex) latest.current.onTab(TAB_ITEMS[i].tab);
        },
        onPanResponderTerminate: () => {
          dragging.current = false;
          setLift(false);
          hovered.current = latest.current.activeIndex;
          slideTo(latest.current.activeIndex);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const lensW = Math.max(0, itemW - 8);
  const lensStyle = {
    width: lensW,
    opacity: active ? 1 : 0,
    transform: [
      { translateX: Animated.add(Animated.multiply(pos, itemW), 4) },
      { scaleX: Animated.add(1, Animated.add(Animated.multiply(stretch, 0.28), Animated.multiply(lift, 0.1))) },
      { scaleY: Animated.add(1, Animated.add(Animated.multiply(stretch, -0.1), Animated.multiply(lift, 0.12))) },
    ],
  };

  return (
    <View style={styles.dock} pointerEvents="box-none">
      <View style={styles.shadow}>
        <View style={styles.glass}>
          <BlurView
            intensity={Platform.OS === 'ios' ? 40 : 60}
            tint="light"
            blurMethod="dimezisBlurViewSdk31Plus"
            blurTarget={blurTarget}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.tint} />
          {/* Light catching the top edge of the glass. */}
          {width > 0 ? (
            <Svg width={width} height={TAB_BAR_HEIGHT} style={StyleSheet.absoluteFill} pointerEvents="none">
              <Defs>
                <LinearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.75} />
                  <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0.12} />
                  <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={width} height={TAB_BAR_HEIGHT} fill="url(#sheen)" />
            </Svg>
          ) : null}

          <View
            ref={barRef}
            style={styles.bar}
            accessibilityRole="tablist"
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            {...pan.panHandlers}
          >
            {width > 0 ? (
              <Animated.View pointerEvents="none" style={[styles.lens, lensStyle]}>
                <View style={styles.lensGlow} />
              </Animated.View>
            ) : null}
            {TAB_ITEMS.map(({ tab, label, Icon }, i) => {
              const on = active === tab;
              // Magnification: full size right under the lens, easing off one tab away.
              const mag = pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: 'clamp' });
              const scale = Animated.add(1, Animated.multiply(mag, Animated.add(MAG, Animated.multiply(lift, 0.12))));
              const rise = Animated.multiply(mag, -3);
              return (
                <Pressable
                  key={tab}
                  onPressIn={() => {
                    setLift(true);
                    if (i !== activeIndex) slideTo(i);
                  }}
                  onPressOut={() => !dragging.current && setLift(false)}
                  onPress={() => {
                    haptic.select();
                    hovered.current = i;
                    onTab(tab);
                  }}
                  style={styles.item}
                  accessibilityRole="tab"
                  accessibilityLabel={badges?.[tab] ? `${t(`tab.${tab}`)}, ${badges[tab]} to do` : t(`tab.${tab}`)}
                  accessibilityState={{ selected: on }}
                  testID={`tab-${label.toLowerCase()}`}
                  hitSlop={4}
                >
                  <Animated.View style={{ alignItems: 'center', transform: [{ translateY: rise }, { scale }] }}>
                    <Icon size={23} color={on ? colors.red : colors.inkSoft} weight={on ? 'fill' : 'regular'} />
                    {badges?.[tab] ? (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{badges[tab]! > 99 ? '99+' : badges[tab]}</Text>
                      </View>
                    ) : null}
                  </Animated.View>
                  <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
                    {t(`tab.${tab}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

const R = TAB_BAR_HEIGHT / 2;

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: GAP, paddingHorizontal: 14, alignItems: 'center' },
  shadow: {
    width: '100%',
    maxWidth: 532,
    borderRadius: R,
    boxShadow: '0px 10px 28px rgba(1, 22, 39, 0.16), 0px 2px 6px rgba(1, 22, 39, 0.08)',
  },
  glass: {
    height: TAB_BAR_HEIGHT,
    borderRadius: R,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
  },
  // Frost over the blur, a touch of paper so the bar never reads grey.
  tint: { ...FILL, backgroundColor: Platform.OS === 'android' ? 'rgba(253, 255, 252, 0.55)' : 'rgba(253, 255, 252, 0.42)' },
  bar: { flex: 1, flexDirection: 'row', userSelect: 'none' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1, paddingTop: 2 },
  label: { fontFamily: font.bodySemi, fontSize: 11, color: colors.inkSoft, userSelect: 'none' },
  labelOn: { fontFamily: font.bodyBold, color: colors.ink },

  lens: {
    position: 'absolute',
    left: 0,
    top: 5,
    height: TAB_BAR_HEIGHT - 12,
    borderRadius: (TAB_BAR_HEIGHT - 12) / 2,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 1)',
    boxShadow: '0px 3px 10px rgba(1, 22, 39, 0.10), inset 0px -2px 6px rgba(231, 29, 54, 0.06)',
    overflow: 'hidden',
  },
  lensGlow: { position: 'absolute', left: 6, right: 6, top: 2, height: '45%', borderRadius: 20, backgroundColor: 'rgba(255, 255, 255, 0.7)' },

  badge: {
    position: 'absolute',
    top: -5,
    right: -12,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  badgeText: { fontFamily: font.bodyBold, fontSize: 10, lineHeight: 12, color: colors.white },
});
