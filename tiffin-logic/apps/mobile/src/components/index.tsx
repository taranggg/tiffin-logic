import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { friendly, type ErrorContext } from '../logic/errors';
import { ArrowLeft, ArrowRight, ArrowsClockwise, CaretDown, Check, PencilSimple, CheckCircle, Eye, EyeSlash, Info, Minus, Plus, Warning, WifiSlash, X } from '../icons';
import { colors, control, font, icon as iconSize, motion, radius, shadow, space, type as typography } from '../theme';
import { BrushShape, Sparkle, Squiggle } from './doodles';
import { useBusy } from '../busy';
import { TiffinMark } from './art';

import { haptic } from '../haptics';

export * from './doodles';
export * from './art';
export * from './mascot';
import { Mascot, MascotFace } from './mascot';

/** Browsers draw a black focus ring on inputs; the design uses a rule instead. */
export const WEB_INPUT_RESET = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null;
const NATIVE = Platform.OS !== 'web';

/* ------------------------------------------------------------------ */
/* Motion                                                              */
/* ------------------------------------------------------------------ */

/**
 * A Pressable that gives a soft squash on touch — every tappable thing in the
 * app uses it so taps feel acknowledged even before the network answers.
 */
const CHOICE_ROLES = ['checkbox', 'radio', 'switch', 'tab'];

export function Tap({
  children,
  onPress,
  onLongPress,
  disabled,
  style,
  scaleTo = 0.96,
  hitSlop,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  accessibilityState,
  testID,
  feedback,
}: {
  /** Haptic on press. Defaults to a selection tick for checkboxes, radios, switches and tabs. */
  feedback?: 'select' | 'tap' | 'none';
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  hitSlop?: number;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'checkbox' | 'switch' | 'link' | 'tab' | 'radio';
  accessibilityState?: { selected?: boolean; checked?: boolean; disabled?: boolean; busy?: boolean; expanded?: boolean };
  testID?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: NATIVE, speed: 40, bounciness: 8 }).start();
  const [outer, inner] = splitLayout(style);
  return (
    <Pressable
      style={outer}
      onPress={
        onPress
          ? () => {
              if (feedback === 'select' || (feedback === undefined && CHOICE_ROLES.includes(accessibilityRole))) haptic.select();
              else if (feedback === 'tap') haptic.tap();
              onPress();
            }
          : undefined
      }
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => to(scaleTo)}
      onPressOut={() => to(1)}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled: !!disabled, ...accessibilityState }}
      testID={testID}
    >
      <Animated.View style={[inner, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/**
 * How a tappable sits in its parent (flex, width, margins, position) has to
 * live on the Pressable itself; how it looks stays on the animated inner view.
 * Without this, `style={{ flex: 1 }}` on a button never reaches the row.
 */
const OUTER_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'minWidth', 'maxWidth',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'left', 'right', 'bottom', 'zIndex',
]);
export function splitLayout(style: StyleProp<ViewStyle>): [ViewStyle, ViewStyle] {
  const flat = (StyleSheet.flatten(style) ?? {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (OUTER_KEYS.has(k) ? outer : inner)[k] = v;
  // The inner view fills whatever width the outer was given.
  if (outer.flex !== undefined || outer.width !== undefined || outer.minWidth !== undefined || outer.alignSelf === 'stretch') inner.flexGrow = 1;
  return [outer as ViewStyle, inner as ViewStyle];
}

/** Lifts content above an absolutely positioned brush or blob (web paints those on top otherwise). */
export function Above({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ position: 'relative', zIndex: 1 }, style]}>{children}</View>;
}

/** Fades and lifts its children in once, on mount. */
export function FadeIn({ children, delay = 0, style, from = 10 }: { children: React.ReactNode; delay?: number; style?: StyleProp<ViewStyle>; from?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // Delays are capped: staggered entrances longer than ~0.4 s read as lag.
    Animated.timing(v, { toValue: 1, duration: motion.slow, delay: Math.min(delay, 120), easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** A gentle shake, used when a form is submitted with a problem. */
export function useShake(): [Animated.Value, () => void] {
  const x = useRef(new Animated.Value(0)).current;
  const shake = () => {
    haptic.error();
    x.setValue(0);
    Animated.sequence(
      [8, -8, 6, -6, 3, 0].map((toValue) => Animated.timing(x, { toValue, duration: 45, useNativeDriver: NATIVE })),
    ).start();
  };
  return [x, shake];
}

/* ------------------------------------------------------------------ */
/* Shell                                                               */
/* ------------------------------------------------------------------ */

export const CONTENT_MAX = 560;

export function Screen({
  children,
  scroll = true,
  style,
  contentStyle,
  footer,
  decor,
  testID,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: React.ReactNode;
  /** Absolutely positioned ornaments that sit behind the content. */
  decor?: React.ReactNode;
  testID?: string;
}) {
  return (
    <KeyboardAvoidingView style={[styles.screen, style]} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID={testID}>
      {decor}
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.content, contentStyle]}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.content, contentStyle]}>{children}</View>
      )}
      {footer ? <BottomBar>{footer}</BottomBar> : null}
    </KeyboardAvoidingView>
  );
}

export function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.bottomBarOuter}>
      <View style={styles.bottomBar}>{children}</View>
    </View>
  );
}

export function IconButton({
  children,
  onPress,
  label,
  tone = 'plain',
  size = control.md,
  disabled,
  testID,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  label: string;
  tone?: 'plain' | 'soft' | 'glass' | 'outline';
  size?: number;
  disabled?: boolean;
  testID?: string;
}) {
  const bg = tone === 'soft' ? colors.tealSoft : tone === 'glass' ? 'rgba(253,255,252,0.94)' : tone === 'outline' ? colors.surface : 'transparent';
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityLabel={label}
      testID={testID}
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' },
        tone === 'outline' && { borderWidth: 1.5, borderColor: colors.line },
        tone === 'glass' && shadow.soft,
        disabled && { opacity: 0.4 },
      ]}
      scaleTo={0.88}
    >
      {children}
    </Tap>
  );
}

/**
 * The row above every screen title: back on the left, a small step counter
 * or actions on the right. Always the same height, so titles never jump.
 */
export function TopBar({ onBack, right, center }: { onBack?: () => void; right?: React.ReactNode; center?: React.ReactNode }) {
  return (
    <View style={styles.topBar}>
      <View style={styles.topSide}>
        {onBack ? (
          <View style={{ marginLeft: -10 }}>
            <IconButton onPress={onBack} label="Go back" testID="back">
              <ArrowLeft size={iconSize.md} color={colors.ink} weight="bold" />
            </IconButton>
          </View>
        ) : null}
      </View>
      <View style={styles.topCenter}>{center}</View>
      <View style={[styles.topSide, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

/** Screen title: Fraunces headline, amber sparkle, optional line and illustration. */
export function Title({
  children,
  sub,
  art,
  sparkle = true,
  size = 'display',
  style,
}: {
  children: React.ReactNode;
  sub?: React.ReactNode;
  art?: React.ReactNode;
  sparkle?: boolean;
  size?: 'display' | 'h1';
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.titleWrap, style]}>
      <View style={styles.flex}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={[size === 'display' ? typography.display : typography.h1, { flexShrink: 1 }]}>
            {children}
          </Text>
          {sparkle ? <Sparkle size={20} style={{ marginLeft: 6, marginTop: -4 }} /> : null}
        </View>
        {sub ? typeof sub === 'string' ? <Text style={styles.titleSub}>{sub}</Text> : sub : null}
      </View>
      {art ? <View style={styles.titleArt}>{art}</View> : null}
    </View>
  );
}

/** The app lockup: three-tier tiffin + two-line wordmark. */
export function Wordmark({ size = 34 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityRole="header" accessibilityLabel="Tiffin Logic">
      <TiffinMark size={size} />
      <View>
        <Text style={[styles.wordmark, { fontSize: size * 0.56, lineHeight: size * 0.56 }]}>tiffin</Text>
        <Text style={[styles.wordmark, { fontSize: size * 0.56, lineHeight: size * 0.6 }]}>logic</Text>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Type                                                                */
/* ------------------------------------------------------------------ */

type TextProps = { children: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number };

export function Display({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.display, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function H1({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.h1, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function H2({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.h2, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function H3({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.h3, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Body({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.body, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Small({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.small, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Caption({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.caption, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
export function Label({ children, style }: TextProps) {
  return <Text style={[typography.label, style]}>{children}</Text>;
}
/** Every rupee and gram: Mukta Bold with tabular figures, so columns line up. */
export function Money({ children, style, numberOfLines }: TextProps) {
  return <Text style={[typography.moneySm, style]} numberOfLines={numberOfLines}>{children}</Text>;
}
/** Older call sites. */
export const Mono = Money;

/* ------------------------------------------------------------------ */
/* Section + layout                                                    */
/* ------------------------------------------------------------------ */

export function SectionHead({
  children,
  right,
  sparkle = true,
  style,
}: {
  children: React.ReactNode;
  right?: React.ReactNode;
  sparkle?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionHead, style]}>
      <View style={styles.sectionHeadLeft}>
        <Text accessibilityRole="header" style={typography.h2}>
          {children}
        </Text>
        {sparkle ? <Sparkle size={15} style={{ marginLeft: 4, marginTop: -3 }} /> : null}
      </View>
      {right}
    </View>
  );
}

export function Divider({ style, color = colors.line }: { style?: StyleProp<ViewStyle>; color?: string }) {
  return <View style={[{ height: 1, backgroundColor: color }, style]} />;
}

/** A soft surface for grouped content. One look for every card in the app. */
export function Card({ children, style, tone = 'white' }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; tone?: 'white' | 'warm' | 'teal' | 'amber' }) {
  const bg = tone === 'warm' ? colors.paperWarm : tone === 'teal' ? colors.tealMist : tone === 'amber' ? colors.amberMist : colors.surface;
  return <View style={[styles.card, { backgroundColor: bg }, tone === 'white' && styles.cardBorder, style]}>{children}</View>;
}

/** A photo with the app's rounded frame. */
export function Photo({
  source,
  width,
  height,
  radius: r = radius.md,
  style,
  overlay,
}: {
  source: ImageSourcePropType;
  width?: number | string;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  overlay?: React.ReactNode;
}) {
  return (
    <View style={[{ width: (width ?? '100%') as number, height, borderRadius: r, overflow: 'hidden', backgroundColor: colors.paperDeep }, style]}>
      <Image source={source} style={styles.photoFill} resizeMode="cover" />
      {overlay}
    </View>
  );
}

/** A dish photo served in a steel thali-bowl rim — the round food portraits. */
export function BowlPhoto({ source, size = 64, style }: { source: ImageSourcePropType; size?: number; style?: StyleProp<ViewStyle> }) {
  const rim = Math.max(3, Math.round(size * 0.07));
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2, padding: rim, backgroundColor: '#C9CED3', borderWidth: 1, borderColor: '#A3AAB0' },
        shadow.soft,
        style,
      ]}
    >
      <View style={{ flex: 1, borderRadius: size, overflow: 'hidden', backgroundColor: colors.paperDeep }}>
        <Image source={source} style={styles.photoFill} resizeMode="cover" />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

/**
 * The red dry-brush call to action. While `loading`, it is locked and the
 * full-screen food loader says what is happening (`loadingTitle`), so a tap
 * never looks ignored. Buttons never carry their own spinner.
 */
export function PrimaryButton({
  title,
  onPress,
  loading,
  loadingTitle,
  disabled,
  arrow = true,
  icon,
  style,
  compact = false,
  testID,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  loadingTitle?: string;
  disabled?: boolean;
  arrow?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  testID?: string;
}) {
  const off = disabled || loading;
  useBusy(!!loading, loadingTitle ?? 'One moment…');
  return (
    <Tap
      onPress={onPress}
      feedback="tap"
      disabled={off}
      accessibilityLabel={loading ? loadingTitle ?? `${title}, working` : title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      testID={testID}
      style={[styles.primaryBtn, compact && styles.primaryBtnCompact, disabled && !loading && { opacity: 0.45 }, style]}
    >
      <BrushShape color={colors.red} variant={0} />
      <Text style={[styles.primaryBtnText, compact && styles.btnTextCompact]}>{title}</Text>
      {icon || arrow ? <Above>{icon ?? <ArrowRight size={compact ? 18 : 20} color={colors.white} weight="bold" />}</Above> : null}
    </Tap>
  );
}

/** Outlined teal pill — "Mark cooked", "Share list". Same height as the primary. */
export function SecondaryButton({
  title,
  onPress,
  tone = 'teal',
  icon,
  style,
  disabled,
  loading,
  loadingTitle,
  compact,
  testID,
}: {
  title: string;
  onPress: () => void;
  tone?: 'teal' | 'ink' | 'red';
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  loading?: boolean;
  /** What the loading overlay says while `loading`. */
  loadingTitle?: string;
  compact?: boolean;
  testID?: string;
}) {
  const c = tone === 'ink' ? colors.ink : tone === 'red' ? colors.red : colors.teal;
  useBusy(!!loading, loadingTitle ?? 'One moment…');
  return (
    <Tap
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityLabel={title}
      accessibilityState={{ busy: !!loading }}
      testID={testID}
      style={[styles.secondaryBtn, compact && { minHeight: control.md }, { borderColor: c }, disabled && { opacity: 0.45 }, style]}
    >
      {icon}
      <Text style={[styles.secondaryText, tone === 'red' && { color: colors.redDark }]}>{title}</Text>
    </Tap>
  );
}

/** Teal dry-brush button — the pantry's "+ Add item". */
export function TealBrushButton({ title, onPress, icon, style, testID }: { title: string; onPress: () => void; icon?: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <Tap onPress={onPress} accessibilityLabel={title} testID={testID} style={[styles.tealBrush, style]}>
      <BrushShape color={colors.teal} variant={0} />
      {icon ? <Above>{icon}</Above> : null}
      <Text style={styles.primaryBtnText}>{title}</Text>
    </Tap>
  );
}

/** Text-only link with an optional leading icon. */
export function TextLink({
  title,
  onPress,
  icon,
  color = colors.ink,
  style,
  underline,
  disabled,
  testID,
}: {
  title: string;
  onPress: () => void;
  icon?: React.ReactNode;
  color?: string;
  style?: StyleProp<ViewStyle>;
  underline?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Tap onPress={onPress} disabled={disabled} accessibilityLabel={title} accessibilityRole="link" testID={testID} style={[styles.textLink, disabled && { opacity: 0.4 }, style]} hitSlop={8}>
      {icon}
      <View>
        <Text style={[styles.textLinkText, { color }]}>{title}</Text>
        {underline ? <Squiggle width={Math.min(140, title.length * 8)} style={{ alignSelf: 'center', marginTop: -2 }} /> : null}
      </View>
    </Tap>
  );
}

/* ------------------------------------------------------------------ */
/* Controls                                                            */
/* ------------------------------------------------------------------ */

/** Selection chip. Selected = teal wash with a tick; unselected = a quiet outline. */
export function Chip({
  label,
  active,
  onPress,
  icon,
  tone = 'teal',
  testID,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
  tone?: 'teal' | 'outline';
  testID?: string;
}) {
  const selected = !!active;
  return (
    <Tap
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel={label}
      accessibilityRole={tone === 'outline' ? 'button' : 'checkbox'}
      accessibilityState={{ selected, checked: selected }}
      scaleTo={0.92}
      testID={testID}
      style={[
        styles.chip,
        selected && tone !== 'outline' ? { backgroundColor: colors.tealSoft, borderColor: colors.tealSoft } : { backgroundColor: colors.surface, borderColor: colors.line },
      ]}
    >
      {selected && tone !== 'outline' ? <Check size={14} color={colors.ink} weight="bold" /> : icon}
      <Text style={[styles.chipText, selected && tone !== 'outline' && { color: colors.ink, fontFamily: font.bodySemi }]}>{label}</Text>
    </Tap>
  );
}

export const Pill = Chip;

/**
 * Planner-style row: a coloured line icon, a label on a hairline, and a bold
 * value with a caret on the right. Shows its own error under the hairline.
 */
export function FieldRow({
  icon,
  label,
  value,
  onPress,
  open,
  underline,
  children,
  error,
  style,
  testID,
  trailing = 'caret',
}: {
  icon?: React.ReactNode;
  label: string;
  value?: React.ReactNode;
  onPress?: () => void;
  open?: boolean;
  underline?: boolean;
  children?: React.ReactNode;
  error?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** What the trailing mark says: a caret opens something here, a pencil goes off to edit it. */
  trailing?: 'caret' | 'edit';
}) {
  const row = (
    <View style={styles.fieldRowInner}>
      <View style={{ flexShrink: 1 }}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {underline ? <Squiggle width={62} style={{ marginTop: -1 }} /> : null}
      </View>
      <View style={styles.flex} />
      {value !== undefined ? typeof value === 'string' || typeof value === 'number' ? <Text style={[styles.fieldValue, { flexShrink: 1, textAlign: 'right' }, !!error && { color: colors.redDark }]} numberOfLines={1}>{value}</Text> : value : null}
      {onPress && trailing === 'edit' ? (
        <View style={{ marginLeft: 8 }}>
          <PencilSimple size={16} color={colors.tealDark} weight="bold" />
        </View>
      ) : onPress ? (
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }], marginLeft: 6 }}>
          <CaretDown size={15} color={colors.ink} weight="bold" />
        </View>
      ) : null}
    </View>
  );
  return (
    <View style={[styles.fieldRow, style]} testID={testID}>
      <View style={styles.fieldIcon}>{icon}</View>
      <View style={[styles.fieldMain, !!error && { borderBottomColor: colors.red }]}>
        {onPress ? (
          <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${label}${typeof value === 'string' ? `: ${value}` : ''}`}
            accessibilityState={{ expanded: !!open }}
            style={({ pressed }) => pressed && { opacity: 0.6 }}
          >
            {row}
          </Pressable>
        ) : (
          row
        )}
        {children}
        {error ? <InlineError message={error} /> : null}
      </View>
    </View>
  );
}

/** Small red line under a field: what is wrong and how to fix it. */
export function InlineError({ message, style }: { message: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.inlineError, style]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Warning size={14} color={colors.redDark} weight="fill" />
      <Text style={styles.inlineErrorText}>{message}</Text>
    </View>
  );
}

/** Boxed text entry with a label, an inline error and an optional reveal toggle. */
export function Field({
  label,
  value,
  onChange,
  placeholder,
  keyboardType,
  hint,
  suffix,
  autoFocus,
  secure,
  accessibilityLabel,
  onSubmit,
  onBlur,
  error,
  leading,
  maxLength,
  returnKeyType,
  textContentType,
  autoComplete,
  testID,
  editable = true,
}: {
  label?: string;
  accessibilityLabel?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'email-address' | 'number-pad';
  hint?: string;
  suffix?: string;
  autoFocus?: boolean;
  secure?: boolean;
  onSubmit?: () => void;
  onBlur?: () => void;
  error?: string;
  leading?: React.ReactNode;
  maxLength?: number;
  returnKeyType?: 'done' | 'next' | 'go' | 'send';
  textContentType?: 'emailAddress' | 'password' | 'newPassword';
  autoComplete?: 'email' | 'password' | 'new-password' | 'off';
  testID?: string;
  editable?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);
  const border = error ? colors.red : focused ? colors.teal : colors.line;
  return (
    <View style={{ marginBottom: space.lg }}>
      {label ? <Text style={styles.fieldTopLabel}>{label}</Text> : null}
      <View style={[styles.fieldBox, { borderColor: border }, focused && !error && { backgroundColor: colors.surface }, !editable && { opacity: 0.6 }]}>
        {leading}
        <TextInput
          value={value}
          onChangeText={onChange}
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityHint={error}
          placeholder={placeholder}
          placeholderTextColor={colors.inkFaint}
          keyboardType={keyboardType ?? 'default'}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus={autoFocus}
          secureTextEntry={secure && !reveal}
          onSubmitEditing={onSubmit}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          maxLength={maxLength}
          returnKeyType={returnKeyType}
          textContentType={textContentType}
          autoComplete={autoComplete}
          editable={editable}
          testID={testID}
          style={styles.fieldInput}
        />
        {suffix ? <Text style={styles.fieldSuffix}>{suffix}</Text> : null}
        {secure ? (
          <Pressable onPress={() => setReveal((r) => !r)} hitSlop={10} accessibilityRole="button" accessibilityLabel={reveal ? 'Hide password' : 'Show password'}>
            {reveal ? <EyeSlash size={20} color={colors.inkSoft} weight="bold" /> : <Eye size={20} color={colors.inkSoft} weight="bold" />}
          </Pressable>
        ) : null}
      </View>
      {error ? <InlineError message={error} /> : hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export function Stepper({ value, onChange, min = 1, max = 20, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label?: string }) {
  return (
    <View style={styles.stepper} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: value }}>
      <Tap
        onPress={() => onChange(Math.max(min, value - 1))}
        feedback="select"
        disabled={value <= min}
        style={[styles.stepperBtn, value <= min && { opacity: 0.35 }]}
        accessibilityLabel={`Fewer ${label ?? ''}`.trim()}
        scaleTo={0.85}
      >
        <Minus size={16} color={colors.tealDark} weight="bold" />
      </Tap>
      <Text style={styles.stepperValue}>{value}</Text>
      <Tap
        onPress={() => onChange(Math.min(max, value + 1))}
        feedback="select"
        disabled={value >= max}
        style={[styles.stepperBtn, value >= max && { opacity: 0.35 }]}
        accessibilityLabel={`More ${label ?? ''}`.trim()}
        scaleTo={0.85}
      >
        <Plus size={16} color={colors.tealDark} weight="bold" />
      </Tap>
    </View>
  );
}

/** Square check box with a little pop when ticked. */
export function TickBox({ checked, onPress, label, size = 20 }: { checked: boolean; onPress: () => void; label?: string; size?: number }) {
  const pop = useRef(new Animated.Value(checked ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: checked ? 1 : 0, useNativeDriver: NATIVE, speed: 22, bounciness: 14 }).start();
  }, [checked, pop]);
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
    >
      <View style={[styles.tick, { width: size, height: size }, checked && styles.tickOn]}>
        <Animated.View style={{ transform: [{ scale: pop }], opacity: pop }}>
          <Check size={size - 6} color={colors.white} weight="bold" />
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** On/off switch drawn to match the palette (teal track when on). */
export function Toggle({ value, onChange, label, testID }: { value: boolean; onChange: (v: boolean) => void; label: string; testID?: string }) {
  const x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: value ? 1 : 0, useNativeDriver: false, speed: 24, bounciness: 6 }).start();
  }, [value, x]);
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onChange(!value);
      }}
      accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} hitSlop={8} testID={testID}>
      <Animated.View style={[styles.toggle, { backgroundColor: x.interpolate({ inputRange: [0, 1], outputRange: [colors.line, colors.teal] }) }]}>
        <Animated.View style={[styles.toggleKnob, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }] }]} />
      </Animated.View>
    </Pressable>
  );
}

export function Avatar({ name, size = 40, tone = 'amber' }: { name: string; size?: number; tone?: 'amber' | 'teal' | 'red' }) {
  const initials = (name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  const bg = tone === 'teal' ? colors.tealSoft : tone === 'red' ? colors.red : colors.amber;
  const fg = tone === 'teal' ? colors.tealDark : colors.white;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={name}>
      <Text style={{ fontFamily: font.displayBold, fontSize: size * 0.38, color: fg }}>{initials}</Text>
    </View>
  );
}

/** The assistant's face: a red circle with a white tiffin. */
export function BotAvatar({ size = 34 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.amberMist, borderWidth: 1.5, borderColor: colors.amberSoft, overflow: 'hidden' }}>
      <MascotFace size={size - 3} />
    </View>
  );
}

/** "1 of 5" with five little bars, the current one red. */
export function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <View style={styles.stepDots} accessibilityLabel={`Step ${step + 1} of ${total}`}>
      <Text style={styles.stepText}>
        {step + 1} of {total}
      </Text>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.stepBar, i < step && { backgroundColor: colors.teal }, i === step && { backgroundColor: colors.red, width: 18 }]} />
        ))}
      </View>
    </View>
  );
}

/** Thin rounded progress bar. Animates when the value changes. */
export function ProgressBar({ value, color = colors.teal, height = 8, style }: { value: number; color?: string; height?: number; style?: StyleProp<ViewStyle> }) {
  const w = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(w, { toValue: Math.max(0, Math.min(100, value)), duration: motion.slow, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [value, w]);
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: colors.paperDeep, overflow: 'hidden' }, style]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value) }}>
      <Animated.View style={{ height, borderRadius: height / 2, backgroundColor: color, width: w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Sheets                                                              */
/* ------------------------------------------------------------------ */

/** A bottom sheet on a dimmed backdrop. Tapping outside closes it. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  // On the web, Escape closes the sheet, as keyboard users expect.
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [visible, onClose]);
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.modalSheet}>
          <View style={styles.modalGrabber} />
          <View style={styles.sheetHead}>
            {title ? <H1 style={{ flex: 1 }}>{title}</H1> : <View style={{ flex: 1 }} />}
            <IconButton onPress={onClose} label="Close" tone="outline" size={control.sm}>
              <X size={16} color={colors.ink} weight="bold" />
            </IconButton>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Older call sites rendered their own toast; the app now has one, in feedback.tsx. */
export function Toast(_: { message: string | null; onHide: () => void }) {
  return null;
}

/* ------------------------------------------------------------------ */
/* States                                                              */
/* ------------------------------------------------------------------ */

/**
 * "Nothing to show yet." Shows the full-screen food loader with a sentence
 * and keeps the page's space empty underneath. Never a small spinner.
 */
export function Loading({ label = 'One moment…', style }: { label?: string; style?: StyleProp<ViewStyle> }) {
  useBusy(true, label);
  return <View style={[styles.stateBox, style]} />;
}

/** Same as Loading, for places that used to show placeholder rows. */
export function SkeletonRows({ label = 'One moment…' }: { rows?: number; photo?: number; label?: string }) {
  useBusy(true, label);
  return null;
}

export type BannerTone = 'info' | 'success' | 'warning' | 'error';

/** A coloured note in the flow of the page: tips, warnings, guest notices. */
export function Banner({
  tone = 'info',
  title,
  message,
  action,
  onAction,
  icon,
  style,
  onClose,
  testID,
}: {
  tone?: BannerTone;
  title?: string;
  message: string;
  action?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onClose?: () => void;
  testID?: string;
}) {
  const palette = {
    info: { bg: colors.tealMist, fg: colors.ink, accent: colors.tealDark },
    success: { bg: colors.tealSoft, fg: colors.ink, accent: colors.tealDark },
    warning: { bg: colors.amberMist, fg: colors.ink, accent: colors.amberDark },
    error: { bg: colors.redMist, fg: colors.redDark, accent: colors.redDark },
  }[tone];
  const glyph =
    icon ??
    (tone === 'success' ? (
      <CheckCircle size={20} color={palette.accent} weight="fill" />
    ) : tone === 'info' ? (
      <Info size={20} color={palette.accent} weight="fill" />
    ) : (
      <Warning size={20} color={palette.accent} weight="fill" />
    ));
  return (
    <View style={[styles.banner, { backgroundColor: palette.bg }, style]} accessibilityRole={tone === 'error' ? 'alert' : undefined} testID={testID}>
      <View style={{ paddingTop: 1 }}>{glyph}</View>
      <View style={{ flex: 1 }}>
        {title ? <Text style={[styles.bannerTitle, { color: palette.fg }]}>{title}</Text> : null}
        <Text style={[styles.bannerText, { color: tone === 'error' ? colors.redDark : colors.inkSoft }]}>{message}</Text>
        {action && onAction ? (
          <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button" accessibilityLabel={action} style={{ alignSelf: 'flex-start', marginTop: 6 }}>
            <Text style={[styles.bannerAction, { color: palette.accent }]}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
      {onClose ? (
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss">
          <X size={16} color={colors.inkSoft} weight="bold" />
        </Pressable>
      ) : null}
    </View>
  );
}

/** An error turned into plain words, with "Try again" when trying again can help. */
export function ErrorNote({
  error,
  message,
  context = 'generic',
  onRetry,
  style,
}: {
  error?: unknown;
  /** A ready-made sentence (older call sites). */
  message?: string;
  context?: ErrorContext;
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const f = error !== undefined ? friendly(error, context) : { title: undefined, message: message ?? 'Something went wrong.', retry: true, kind: 'server' as const };
  return (
    <Banner
      tone="error"
      title={f.title}
      message={f.message}
      icon={f.kind === 'offline' ? <WifiSlash size={20} color={colors.redDark} weight="bold" /> : undefined}
      action={onRetry && f.retry ? 'Try again' : undefined}
      onAction={onRetry}
      style={[{ marginVertical: space.md }, style]}
      testID="error-note"
    />
  );
}

/** Full-height friendly failure: illustration, sentence, retry. */
export function ErrorState({ error, context, onRetry, onBack, art }: { error: unknown; context?: ErrorContext; onRetry?: () => void; onBack?: () => void; art?: React.ReactNode }) {
  const f = friendly(error, context);
  return (
    <View style={styles.errorState} testID="error-state">
      {art ?? (
        <View>
          <Mascot mood="oops" size={110} />
          <View style={[styles.errorIcon, styles.errorBadge]}>
            {f.kind === 'offline' ? <WifiSlash size={18} color={colors.redDark} weight="bold" /> : <Warning size={18} color={colors.redDark} weight="fill" />}
          </View>
        </View>
      )}
      <H2 style={{ textAlign: 'center', marginTop: space.lg }}>{f.title}</H2>
      <Body style={{ textAlign: 'center', marginTop: space.xs, maxWidth: 320 }}>{f.message}</Body>
      <View style={{ marginTop: space.xl, alignSelf: 'stretch', gap: space.sm }}>
        {onRetry && f.retry ? <PrimaryButton title="Try again" onPress={onRetry} arrow={false} icon={<ArrowsClockwise size={18} color={colors.white} weight="bold" />} /> : null}
        {onBack ? <SecondaryButton title="Go back" onPress={onBack} tone="ink" /> : null}
      </View>
    </View>
  );
}

export function Empty({ art, title, body, action, style }: { art?: React.ReactNode; title: string; body?: string; action?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.empty, style]}>
      {art ?? <Mascot mood="sleepy" size={100} />}
      <H2 style={{ textAlign: 'center', marginTop: space.md }}>{title}</H2>
      {body ? <Body style={{ textAlign: 'center', marginTop: space.xs, maxWidth: 320 }}>{body}</Body> : null}
      {action ? <View style={{ marginTop: space.lg, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

export const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.paper },
  scrollContent: { flexGrow: 1 },
  photoFill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  content: { width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', paddingHorizontal: space.gutter, paddingTop: space.sm, paddingBottom: space.xxxl },
  bottomBarOuter: { backgroundColor: colors.paper, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  bottomBar: { width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', paddingHorizontal: space.gutter, paddingTop: space.md, paddingBottom: space.md },

  topBar: { flexDirection: 'row', alignItems: 'center', height: control.md + 4, marginBottom: space.xs },
  topSide: { minWidth: control.md, flexDirection: 'row', alignItems: 'center' },
  topCenter: { flex: 1, alignItems: 'center' },

  titleWrap: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: space.lg },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  titleSub: { ...typography.body, marginTop: space.xs, maxWidth: 320 },
  titleArt: { marginLeft: space.sm, marginTop: -space.sm },

  wordmark: { fontFamily: font.displayBold, color: colors.ink, letterSpacing: -0.4 },

  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  sectionHeadLeft: { flexDirection: 'row', alignItems: 'flex-start' },

  card: { borderRadius: radius.md, padding: space.lg },
  cardBorder: { borderWidth: 1, borderColor: colors.lineSoft, ...shadow.soft },

  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: control.sm,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    marginRight: space.sm,
    marginBottom: space.sm,
  },
  chipText: { fontFamily: font.bodyMedium, fontSize: 14, color: colors.inkSoft },

  primaryBtn: { minHeight: control.lg, paddingHorizontal: space.xxl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  primaryBtnCompact: { minHeight: control.lg, paddingHorizontal: space.xl },
  primaryBtnText: { ...typography.button },
  btnTextCompact: { fontSize: 16 },

  secondaryBtn: {
    minHeight: control.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.8,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    backgroundColor: colors.paper,
  },
  secondaryText: { fontFamily: font.bodyBold, fontSize: 16, color: colors.ink },

  tealBrush: { minHeight: control.lg, paddingHorizontal: space.xxl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'center' },

  textLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: control.md },
  textLinkText: { fontFamily: font.bodySemi, fontSize: 15.5 },

  fieldRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  fieldIcon: { width: 26, alignItems: 'center', paddingTop: 11 },
  fieldMain: { flex: 1, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: space.sm },
  fieldRowInner: { flexDirection: 'row', alignItems: 'center', minHeight: control.md },
  fieldLabel: { fontFamily: font.bodyMedium, fontSize: 15.5, color: colors.ink },
  fieldValue: { fontFamily: font.bodyBold, fontSize: 15.5, color: colors.ink, textAlign: 'right' },

  fieldTopLabel: { fontFamily: font.bodySemi, fontSize: 14, color: colors.ink, marginBottom: 6 },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: control.lg,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    backgroundColor: colors.paperWarm,
  },
  fieldInput: { flex: 1, minWidth: 0, fontFamily: font.bodyMedium, fontSize: 16.5, color: colors.ink, paddingVertical: 12, ...WEB_INPUT_RESET },
  fieldSuffix: { fontFamily: font.bodyMedium, fontSize: 14, color: colors.inkFaint },
  fieldHint: { ...typography.caption, marginTop: 6 },

  inlineError: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, marginTop: 6 },
  inlineErrorText: { flex: 1, fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 18, color: colors.redDark },

  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepperBtn: { width: control.sm, height: control.sm, borderRadius: control.sm / 2, backgroundColor: colors.tealSoft, alignItems: 'center', justifyContent: 'center' },
  stepperValue: { fontFamily: font.bodyBold, fontSize: 18, color: colors.ink, minWidth: 28, textAlign: 'center', fontVariant: ['tabular-nums'] },

  tick: { borderRadius: 5, borderWidth: 1.8, borderColor: colors.inkSoft, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: colors.teal, borderColor: colors.teal },

  toggle: { width: 48, height: 28, borderRadius: 14, padding: 3 },
  toggleKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white, ...shadow.soft },

  stepDots: { alignItems: 'flex-end', gap: 5 },
  stepText: { fontFamily: font.bodyBold, fontSize: 14, color: colors.ink },
  stepBar: { width: 10, height: 4, borderRadius: 2, backgroundColor: colors.line },

  modalBackdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  modalSheet: {
    width: '100%',
    maxWidth: CONTENT_MAX,
    maxHeight: '88%',
    alignSelf: 'center',
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: space.gutter,
    paddingTop: space.sm,
    paddingBottom: space.xxl,
  },
  modalGrabber: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line, alignSelf: 'center', marginBottom: space.md },
  sheetHead: { flexDirection: 'row', alignItems: 'center', marginBottom: space.md, gap: space.md },

  stateBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: space.xxxl },

  banner: { flexDirection: 'row', gap: space.md, borderRadius: radius.md, padding: space.md, paddingRight: space.lg },
  bannerTitle: { fontFamily: font.bodyBold, fontSize: 15, lineHeight: 20 },
  bannerText: { fontFamily: font.bodyMedium, fontSize: 14, lineHeight: 20 },
  bannerAction: { fontFamily: font.bodyBold, fontSize: 14, textDecorationLine: 'underline' },

  errorState: { alignItems: 'center', justifyContent: 'center', paddingVertical: space.xxxl, paddingHorizontal: space.lg, flex: 1 },
  errorIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.redMist, alignItems: 'center', justifyContent: 'center' },
  errorBadge: { position: 'absolute', right: -6, top: 0, width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.paper },

  empty: { alignItems: 'center', paddingVertical: space.xxl, paddingHorizontal: space.lg },
});
