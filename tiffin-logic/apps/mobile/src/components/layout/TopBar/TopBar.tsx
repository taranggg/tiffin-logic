import React from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton } from '../../buttons/IconButton';
import { ArrowLeft } from '../../../constants';
import { colors, control, icon as iconSize, space } from '../../../theme';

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

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', height: control.md + 4, marginBottom: space.xs },
  topSide: { minWidth: control.md, flexDirection: 'row', alignItems: 'center' },
  topCenter: { flex: 1, alignItems: 'center' },
});
