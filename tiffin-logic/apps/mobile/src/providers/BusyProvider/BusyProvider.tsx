import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { FoodLoader } from '../../components/illustrations/FoodLoader';
import { BUSY_SHOW_DELAY_MS, busyLabel, hideDelay } from '../../logic';
import { colors, font, radius, shadow, space } from '../../theme';

/**
 * The single way the app shows "working on it": the food line-drawing on a
 * full-screen overlay, with one sentence saying what is happening.
 * Buttons and lists never carry their own small spinners.
 *
 *   useBusy(saving, 'Saving your pantry…');   // shown while `saving` is true
 *
 * Several jobs can overlap; the newest sentence is shown and the overlay stays
 * until the last one ends. Very quick work (under 180 ms) never shows it, and
 * once it appears it stays at least 700 ms, so it never flickers.
 */
interface BusyApi {
  start: (label: string) => number;
  stop: (id: number) => void;
}

const BusyContext = createContext<BusyApi>({ start: () => 0, stop: () => undefined });

/** Shows the loading overlay with `label` for as long as `active` is true. */
export function useBusy(active: boolean, label: string) {
  const { start, stop } = useContext(BusyContext);
  useEffect(() => {
    if (!active) return;
    const id = start(label);
    return () => stop(id);
  }, [active, label, start, stop]);
}

export function BusyProvider({ children }: { children: React.ReactNode }) {
  const [jobs, setJobs] = useState<{ id: number; label: string }[]>([]);
  const [shown, setShown] = useState(false);
  const shownAt = useRef<number | null>(null);
  const seq = useRef(0);

  const start = useCallback((label: string) => {
    seq.current += 1;
    const id = seq.current;
    setJobs((j) => [...j, { id, label }]);
    return id;
  }, []);
  const stop = useCallback((id: number) => setJobs((j) => j.filter((x) => x.id !== id)), []);

  const busy = jobs.length > 0;
  useEffect(() => {
    if (busy && !shown) {
      const t = setTimeout(() => {
        shownAt.current = Date.now();
        setShown(true);
      }, BUSY_SHOW_DELAY_MS);
      return () => clearTimeout(t);
    }
    if (!busy && shown) {
      const t = setTimeout(() => {
        shownAt.current = null;
        setShown(false);
      }, hideDelay(shownAt.current, Date.now()));
      return () => clearTimeout(t);
    }
    return undefined;
  }, [busy, shown]);

  // Keep the last sentence while the overlay fades out.
  const lastLabel = useRef('');
  if (busy) lastLabel.current = busyLabel(jobs);

  const api = useMemo(() => ({ start, stop }), [start, stop]);
  return (
    <BusyContext.Provider value={api}>
      {children}
      <BusyOverlay visible={shown} label={lastLabel.current} />
    </BusyContext.Provider>
  );
}

function BusyOverlay({ visible, label }: { visible: boolean; label: string }) {
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible && Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility?.(label);
    Animated.timing(fade, { toValue: visible ? 1 : 0, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [visible, label, fade]);

  // A Modal sits above everything, including open sheets.
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={() => undefined}>
      <Animated.View style={[styles.backdrop, { opacity: fade }]} testID="busy-overlay" accessibilityViewIsModal>
        <View style={styles.card} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite">
          <FoodLoader size={150} />
          <Text style={styles.label}>{label}</Text>
        </View>
      </Animated.View>
    </Modal>
  );
}

/** Full-page loading, for the splash and for screens with nothing to show yet. */
export function FullLoader({ label }: { label: string }) {
  return (
    <View style={styles.full} accessibilityRole="progressbar" accessibilityLabel={label}>
      <FoodLoader size={170} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(253, 255, 252, 0.92)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  card: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    paddingVertical: space.xl,
    paddingHorizontal: space.xxl,
    maxWidth: 320,
    ...shadow.lift,
  },
  full: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper, padding: space.xl },
  label: { fontFamily: font.bodyBold, fontSize: 16, lineHeight: 22, color: colors.ink, textAlign: 'center', marginTop: space.sm },
});
