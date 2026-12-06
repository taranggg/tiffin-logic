import React from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { useBusy } from '../../../providers/BusyProvider';
import { space } from '../../../theme';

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

const styles = StyleSheet.create({
  stateBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: space.xxxl },
});
