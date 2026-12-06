import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { Mascot, Sparkle, Wordmark } from '../components';
import { useReducedMotion } from '../hooks';
import { translate } from '../logic';
import { colors, font, space } from '../theme';

const NATIVE = Platform.OS !== 'web';

/**
 * Geometry shared with the native splash (assets/splash-icon.png, drawn by
 * scripts/brand-assets.mjs and shown at `imageWidth: 220` in app.json): the
 * image is a 1024 box with the plate (r 300) and Buddy (600 tall) at its centre.
 * Matching it here means the hand-off from native to JS splash doesn't jump.
 */
const BOX = 220;
const K = BOX / 1024;
const PLATE = 600 * K;
const BUDDY_W = (600 / 1.25) * K;

/**
 * The launch screen: Tiffin Buddy waving on his amber plate, the wordmark and
 * the promise underneath. Shown while sign-in and first-run state restore.
 */
export function Splash() {
  const reduced = useReducedMotion();
  const fade = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) return;
    Animated.timing(fade, { toValue: 1, duration: 420, delay: 120, useNativeDriver: NATIVE }).start();
  }, [fade, reduced]);
  const rise = fade.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });

  return (
    <View style={styles.root} testID="screen-splash" accessibilityLabel="Tiffin Logic is opening">
      <View style={styles.art}>
        <View style={styles.plate}>
          <View style={styles.ring} />
        </View>
        <Sparkle size={110 * K} style={styles.sparkle} />
        <Mascot mood="wave" size={BUDDY_W} />
      </View>

      <Animated.View style={[styles.copy, { opacity: fade, transform: [{ translateY: rise }] }]}>
        <Wordmark size={44} />
        <Text style={styles.tagline}>
          {translate('en', 'welcome.h1')} {translate('en', 'welcome.h2')}
        </Text>
        <Text style={styles.status}>Setting the table…</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
  art: { width: BOX, height: BOX, alignItems: 'center', justifyContent: 'center' },
  plate: {
    position: 'absolute',
    width: PLATE,
    height: PLATE,
    borderRadius: PLATE / 2,
    backgroundColor: colors.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { width: PLATE * 0.86, height: PLATE * 0.86, borderRadius: PLATE * 0.43, borderWidth: 2.2, borderColor: '#FFB84D' },
  sparkle: { position: 'absolute', left: 170 * K, top: 170 * K, transform: [{ rotate: '-6deg' }] },
  // Sits below the centred art without pushing it off centre.
  copy: { position: 'absolute', top: '50%', marginTop: BOX / 2 + space.sm, alignItems: 'center', gap: space.sm },
  tagline: { fontFamily: font.bodySemi, fontSize: 16, color: colors.inkSoft, marginTop: space.xs },
  status: { fontFamily: font.bodyMedium, fontSize: 13.5, color: colors.inkFaint, marginTop: space.lg },
});
