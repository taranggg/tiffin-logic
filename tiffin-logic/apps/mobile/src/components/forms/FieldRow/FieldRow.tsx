import React from 'react';
import { Pressable, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { InlineError } from '../InlineError';
import { Squiggle } from '../../illustrations/Doodles';
import { CaretDown, PencilSimple } from '../../../constants';
import { colors, control, font, space } from '../../../theme';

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
  valueLabel,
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
  /** Spoken value when `value` is a node (e.g. a shortened list): the full text. */
  valueLabel?: string;
}) {
  const spoken = valueLabel ?? (typeof value === 'string' ? value : undefined);
  const row = (
    <View style={styles.fieldRowInner}>
      {/* The label never gives up width: the value truncates instead. */}
      <View style={{ flexShrink: 0, marginRight: space.md }}>
        <Text style={styles.fieldLabel} numberOfLines={1}>
          {label}
        </Text>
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
            accessibilityLabel={`${label}${spoken ? `: ${spoken}` : ''}`}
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

const styles = StyleSheet.create({
  fieldRowInner: { flexDirection: 'row', alignItems: 'center', minHeight: control.md },
  fieldLabel: { fontFamily: font.bodyMedium, fontSize: 15.5, color: colors.ink },
  flex: { flex: 1 },
  fieldValue: { fontFamily: font.bodyBold, fontSize: 15.5, color: colors.ink, textAlign: 'right' },
  fieldRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  fieldIcon: { width: 26, alignItems: 'center', paddingTop: 11 },
  fieldMain: { flex: 1, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: space.sm },
});
