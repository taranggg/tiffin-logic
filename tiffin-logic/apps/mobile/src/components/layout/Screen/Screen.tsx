import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { BottomBar } from '../BottomBar';
import { useTabBarSpace } from '../../navigation/TabBar';
import { colors, radius, space } from '../../../theme';
import { useLayout } from '../../../hooks';

export function Screen({
  children,
  scroll = true,
  style,
  contentStyle,
  footer,
  decor,
  wide,
  focus,
  testID,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  footer?: React.ReactNode;
  /** Absolutely positioned ornaments that sit behind the content. */
  decor?: React.ReactNode;
  /** A page that uses two columns on big screens: let it grow past a reading column. */
  wide?: boolean;
  /**
   * A focused, step-by-step flow (the planner, signing in). On big screens it
   * becomes a card in the middle of a warm page, its footer inside the card,
   * so the question and its Next button stay together.
   */
  focus?: boolean;
  testID?: string;
}) {
  // Room for the floating tab bar: under the footer if there is one, else under the content.
  const tabSpace = useTabBarSpace();
  // Phones keep the design's own column. Bigger screens get a roomier margin
  // and a reading-width column, or a wider canvas for two-column pages.
  const { readMax, wideMax, gutter, isPhone, split } = useLayout();
  const maxWidth = wide && split ? wideMax : readMax;
  const column = { maxWidth, paddingHorizontal: gutter, paddingTop: isPhone ? space.sm : space.xl };
  const bottom = footer ? undefined : tabSpace ? { paddingBottom: space.xxxl + tabSpace } : undefined;

  if (focus && !isPhone) {
    return (
      <KeyboardAvoidingView style={[styles.screen, styles.focusPage, style]} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID={testID}>
        <ScrollView style={styles.flex} contentContainerStyle={[styles.focusScroll, { padding: gutter }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={[styles.focusCard, { maxWidth: readMax }]}>
            {decor}
            <View style={[styles.focusBody, contentStyle]}>{children}</View>
            {footer ? <View style={styles.focusFoot}>{footer}</View> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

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
          <View style={[styles.content, column, contentStyle, bottom]}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.content, column, contentStyle, bottom]}>{children}</View>
      )}
      {footer ? <BottomBar bottomSpace={tabSpace} maxWidth={maxWidth}>{footer}</BottomBar> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  focusPage: { backgroundColor: colors.paperWarm },
  focusScroll: { flexGrow: 1, justifyContent: 'center' },
  focusCard: {
    width: '100%',
    minHeight: 560,
    alignSelf: 'center',
    backgroundColor: colors.paper,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    boxShadow: '0px 18px 48px rgba(1, 22, 39, 0.08)',
    overflow: 'hidden',
  },
  focusBody: { flex: 1, paddingHorizontal: space.xxl, paddingTop: space.xl, paddingBottom: space.xl },
  focusFoot: { borderTopWidth: 1, borderTopColor: colors.lineSoft, paddingHorizontal: space.xxl, paddingVertical: space.lg },
  content: { width: '100%', alignSelf: 'center', paddingTop: space.sm, paddingBottom: space.xxxl },
});
