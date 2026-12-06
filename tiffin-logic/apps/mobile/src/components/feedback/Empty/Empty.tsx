import React from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { Mascot } from '../../illustrations/Mascot';
import { Body, H2 } from '../../typography/Text';
import { space } from '../../../theme';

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

const styles = StyleSheet.create({
  empty: { alignItems: 'center', paddingVertical: space.xxl, paddingHorizontal: space.lg },
});
