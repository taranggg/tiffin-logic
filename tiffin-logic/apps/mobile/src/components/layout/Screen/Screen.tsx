import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { BottomBar } from '../BottomBar';
import { useTabBarSpace } from '../../navigation/TabBar';
import { colors, space } from '../../../theme';
import { useLayout } from '../../../hooks';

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
  // Room for the floating tab bar: under the footer if there is one, else under the content.
  const tabSpace = useTabBarSpace();
  // Wider column on tablets and the web; phones keep the design's own width.
  const { contentMax, s } = useLayout();
  const column = { maxWidth: contentMax, paddingHorizontal: s(space.gutter) };
  const bottom = footer ? undefined : tabSpace ? { paddingBottom: space.xxxl + tabSpace } : undefined;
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
      {footer ? <BottomBar bottomSpace={tabSpace}>{footer}</BottomBar> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { width: '100%', alignSelf: 'center', paddingTop: space.sm, paddingBottom: space.xxxl },
});
