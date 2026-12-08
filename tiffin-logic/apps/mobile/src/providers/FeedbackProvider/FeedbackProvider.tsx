import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckCircle, Info, Warning, WifiSlash, X } from '../../constants';
import { colors, font, radius, shadow, space } from '../../theme';
import { useLayout } from '../../hooks';

/**
 * App-wide feedback. Any screen can say "Saved", "Added 2 items" or "That
 * did not work" with one call, and every message looks and moves the same.
 *
 *   const { notify } = useFeedback();
 *   notify('Plan saved', 'success');
 *
 * Messages queue rather than overwrite, are announced to screen readers, and
 * can be tapped away.
 */
export type Tone = 'success' | 'info' | 'warning' | 'error' | 'offline';

interface Note {
  id: number;
  message: string;
  tone: Tone;
}

interface FeedbackApi {
  notify: (message: string, tone?: Tone) => void;
}

const FeedbackContext = createContext<FeedbackApi>({ notify: () => undefined });

export function useFeedback(): FeedbackApi {
  return useContext(FeedbackContext);
}

/**
 * Lets the shell lift toasts above the tab bar, and (on big screens) shift
 * them right of the side navigation so they centre on the page, not the window.
 */
const OffsetContext = createContext<(bottom: number, left?: number) => void>(() => undefined);
export function useToastOffset() {
  return useContext(OffsetContext);
}

const VISIBLE_MS = 2600;

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [queue, setQueue] = useState<Note[]>([]);
  const [offset, setOffsetState] = useState({ bottom: 24, left: 0 });
  const setOffset = useCallback((bottom: number, left = 0) => setOffsetState((o) => (o.bottom === bottom && o.left === left ? o : { bottom, left })), []);
  const seq = useRef(0);

  const notify = useCallback((message: string, tone: Tone = 'success') => {
    seq.current += 1;
    const note = { id: seq.current, message, tone };
    setQueue((q) => (q.some((n) => n.message === message) ? q : [...q.slice(-2), note]));
    if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility?.(message);
  }, []);

  const dismiss = useCallback((id: number) => setQueue((q) => q.filter((n) => n.id !== id)), []);
  const api = useMemo(() => ({ notify }), [notify]);
  const head = queue[0];

  return (
    <FeedbackContext.Provider value={api}>
      <OffsetContext.Provider value={setOffset}>
        {children}
        <View pointerEvents="box-none" style={[styles.host, { bottom: offset.bottom, left: offset.left }]}>
          {head ? <ToastView key={head.id} note={head} onDone={() => dismiss(head.id)} /> : null}
        </View>
      </OffsetContext.Provider>
    </FeedbackContext.Provider>
  );
}

const TONE = {
  success: { bg: colors.ink, fg: colors.white, accent: colors.teal },
  info: { bg: colors.ink, fg: colors.white, accent: colors.amber },
  warning: { bg: colors.amberSoft, fg: colors.ink, accent: colors.amberDark },
  error: { bg: colors.redDark, fg: colors.white, accent: colors.white },
  offline: { bg: colors.inkSoft, fg: colors.white, accent: colors.white },
} as const;

function ToneIcon({ tone }: { tone: Tone }) {
  const c = TONE[tone].accent;
  switch (tone) {
    case 'success':
      return <CheckCircle size={20} color={c} weight="fill" />;
    case 'warning':
      return <Warning size={20} color={c} weight="fill" />;
    case 'error':
      return <Warning size={20} color={c} weight="fill" />;
    case 'offline':
      return <WifiSlash size={20} color={c} weight="bold" />;
    default:
      return <Info size={20} color={c} weight="fill" />;
  }
}

function ToastView({ note, onDone }: { note: Note; onDone: () => void }) {
  const { readMax } = useLayout();
  const v = useRef(new Animated.Value(0)).current;
  const native = Platform.OS !== 'web';

  useEffect(() => {
    const anim = Animated.sequence([
      Animated.spring(v, { toValue: 1, useNativeDriver: native, speed: 18, bounciness: 7 }),
      Animated.delay(note.tone === 'error' ? VISIBLE_MS + 1400 : VISIBLE_MS),
      Animated.timing(v, { toValue: 0, duration: 200, useNativeDriver: native }),
    ]);
    anim.start(({ finished }) => finished && onDone());
    return () => anim.stop();
  }, [v, note, onDone, native]);

  const t = TONE[note.tone];
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      testID="toast"
      style={[
        styles.toast,
        { maxWidth: readMax - 40 },
        { backgroundColor: t.bg, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] },
      ]}
    >
      <ToneIcon tone={note.tone} />
      <Text style={[styles.text, { color: t.fg }]}>{note.message}</Text>
      <Pressable onPress={onDone} hitSlop={10} accessibilityLabel="Dismiss message" accessibilityRole="button">
        <X size={16} color={t.fg} weight="bold" />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: space.gutter },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    width: '100%',
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    ...shadow.lift,
  },
  text: { flex: 1, fontFamily: font.bodySemi, fontSize: 14.5, lineHeight: 20 },
});
