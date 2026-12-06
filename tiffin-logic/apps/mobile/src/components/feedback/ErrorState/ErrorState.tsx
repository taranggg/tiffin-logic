import React from 'react';
import { StyleSheet, View } from 'react-native';
import { PrimaryButton } from '../../buttons/PrimaryButton';
import { SecondaryButton } from '../../buttons/SecondaryButton';
import { Mascot } from '../../illustrations/Mascot';
import { Body, H2 } from '../../typography/Text';
import { ArrowsClockwise, Warning, WifiSlash } from '../../../constants';
import { type ErrorContext, friendly } from '../../../logic';
import { colors, space } from '../../../theme';

/** Full-height friendly failure: illustration, sentence, retry. */
export function ErrorState({ error, context, onRetry, onBack, art }: { error: unknown; context?: ErrorContext; onRetry?: () => void; onBack?: () => void; art?: React.ReactNode }) {
  const f = friendly(error, context);
  return (
    <View style={styles.errorState} testID="error-state">
      {art ?? (
        <View>
          <Mascot mood="oops" size={110} />
          <View style={[styles.errorIcon, styles.errorBadge]}>
            {f.kind === 'offline' ? <WifiSlash size={18} color={colors.redDark} weight="bold" /> : <Warning size={18} color={colors.redDark} weight="fill" />}
          </View>
        </View>
      )}
      <H2 style={{ textAlign: 'center', marginTop: space.lg }}>{f.title}</H2>
      <Body style={{ textAlign: 'center', marginTop: space.xs, maxWidth: 320 }}>{f.message}</Body>
      <View style={{ marginTop: space.xl, alignSelf: 'stretch', gap: space.sm }}>
        {onRetry && f.retry ? <PrimaryButton title="Try again" onPress={onRetry} arrow={false} icon={<ArrowsClockwise size={18} color={colors.white} weight="bold" />} /> : null}
        {onBack ? <SecondaryButton title="Go back" onPress={onBack} tone="ink" /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  errorState: { alignItems: 'center', justifyContent: 'center', paddingVertical: space.xxxl, paddingHorizontal: space.lg, flex: 1 },
  errorIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.redMist, alignItems: 'center', justifyContent: 'center' },
  errorBadge: { position: 'absolute', right: -6, top: 0, width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.paper },
});
