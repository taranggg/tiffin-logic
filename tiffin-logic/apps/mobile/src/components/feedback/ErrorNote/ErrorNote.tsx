import React from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import { Banner } from '../Banner';
import { WifiSlash } from '../../../constants';
import { type ErrorContext, friendly } from '../../../logic';
import { colors, space } from '../../../theme';

/** An error turned into plain words, with "Try again" when trying again can help. */
export function ErrorNote({
  error,
  message,
  context = 'generic',
  onRetry,
  style,
}: {
  error?: unknown;
  /** A ready-made sentence (older call sites). */
  message?: string;
  context?: ErrorContext;
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const f = error !== undefined ? friendly(error, context) : { title: undefined, message: message ?? 'Something went wrong.', retry: true, kind: 'server' as const };
  return (
    <Banner
      tone="error"
      title={f.title}
      message={f.message}
      icon={f.kind === 'offline' ? <WifiSlash size={20} color={colors.redDark} weight="bold" /> : undefined}
      action={onRetry && f.retry ? 'Try again' : undefined}
      onAction={onRetry}
      style={[{ marginVertical: space.md }, style]}
      testID="error-note"
    />
  );
}
