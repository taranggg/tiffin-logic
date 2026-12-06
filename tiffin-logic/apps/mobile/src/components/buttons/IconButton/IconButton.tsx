import React from 'react';
import { Tap } from '../../primitives/Tap';
import { colors, control, shadow } from '../../../theme';

export function IconButton({
  children,
  onPress,
  label,
  tone = 'plain',
  size = control.md,
  disabled,
  testID,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  label: string;
  tone?: 'plain' | 'soft' | 'glass' | 'outline';
  size?: number;
  disabled?: boolean;
  testID?: string;
}) {
  const bg = tone === 'soft' ? colors.tealSoft : tone === 'glass' ? 'rgba(253,255,252,0.94)' : tone === 'outline' ? colors.surface : 'transparent';
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityLabel={label}
      testID={testID}
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' },
        tone === 'outline' && { borderWidth: 1.5, borderColor: colors.line },
        tone === 'glass' && shadow.soft,
        disabled && { opacity: 0.4 },
      ]}
      scaleTo={0.88}
    >
      {children}
    </Tap>
  );
}
