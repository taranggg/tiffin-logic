import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { BottomBar } from '../BottomBar';
import { useTabBarSpace } from '../../navigation/TabBar';
import { CONTENT_MAX, colors, space } from '../../../theme';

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
          <View style={[styles.content, contentStyle, bottom]}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.content, contentStyle, bottom]}>{children}</View>
      )}
      {footer ? <BottomBar bottomSpace={tabSpace}>{footer}</BottomBar> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', paddingHorizontal: space.gutter, paddingTop: space.sm, paddingBottom: space.xxxl },
});
