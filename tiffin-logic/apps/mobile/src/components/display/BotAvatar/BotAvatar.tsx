import React from 'react';
import { View } from 'react-native';
import { MascotFace } from '../../illustrations/Mascot';
import { colors } from '../../../theme';

/** The assistant's face: a red circle with a white tiffin. */
export function BotAvatar({ size = 34 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.amberMist, borderWidth: 1.5, borderColor: colors.amberSoft, overflow: 'hidden' }}>
      <MascotFace size={size - 3} />
    </View>
  );
}
