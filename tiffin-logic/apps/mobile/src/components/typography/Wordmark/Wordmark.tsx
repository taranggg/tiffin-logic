import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TiffinMark } from '../../illustrations/Art';
import { colors, font } from '../../../theme';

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

const styles = StyleSheet.create({
  wordmark: { fontFamily: font.displayBold, color: colors.ink, letterSpacing: -0.4 },
});
