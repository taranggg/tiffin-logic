import React from 'react';
import { Pressable, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { CheckCircle, Info, Warning, X } from '../../../constants';
import { colors, font, radius, space } from '../../../theme';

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

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', gap: space.md, borderRadius: radius.md, padding: space.md, paddingRight: space.lg },
  bannerTitle: { fontFamily: font.bodyBold, fontSize: 15, lineHeight: 20 },
  bannerText: { fontFamily: font.bodyMedium, fontSize: 14, lineHeight: 20 },
  bannerAction: { fontFamily: font.bodyBold, fontSize: 14, textDecorationLine: 'underline' },
});
