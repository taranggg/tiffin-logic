import React from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Squiggle } from '../../illustrations/Doodles';
import { Tap } from '../../primitives/Tap';
import { colors, control, font } from '../../../theme';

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

const styles = StyleSheet.create({
  textLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: control.md },
  textLinkText: { fontFamily: font.bodySemi, fontSize: 15.5 },
});
