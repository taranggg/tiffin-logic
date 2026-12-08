import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { InlineError } from '../InlineError';
import { Eye, EyeSlash } from '../../../constants';
import { WEB_INPUT_RESET, colors, control, font, radius, space, type as typography } from '../../../theme';

/** Boxed text entry with a label, an inline error and an optional reveal toggle. */
export function Field({
  label,
  value,
  onChange,
  placeholder,
  keyboardType,
  hint,
  suffix,
  autoFocus,
  secure,
  accessibilityLabel,
  onSubmit,
  onBlur,
  error,
  leading,
  maxLength,
  returnKeyType,
  textContentType,
  autoComplete,
  testID,
  editable = true,
  autoCapitalize = 'none',
}: {
  label?: string;
  accessibilityLabel?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'email-address' | 'number-pad' | 'phone-pad';
  hint?: string;
  suffix?: string;
  autoFocus?: boolean;
  secure?: boolean;
  onSubmit?: () => void;
  onBlur?: () => void;
  error?: string;
  leading?: React.ReactNode;
  maxLength?: number;
  returnKeyType?: 'done' | 'next' | 'go' | 'send';
  textContentType?: 'emailAddress' | 'password' | 'newPassword' | 'oneTimeCode' | 'name' | 'telephoneNumber' | 'addressCity';
  autoComplete?: 'email' | 'password' | 'new-password' | 'one-time-code' | 'off' | 'name' | 'tel';
  testID?: string;
  editable?: boolean;
  autoCapitalize?: 'none' | 'words' | 'sentences';
}) {
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);
  const border = error ? colors.red : focused ? colors.teal : colors.line;
  return (
    <View style={{ marginBottom: space.lg }}>
      {label ? <Text style={styles.fieldTopLabel}>{label}</Text> : null}
      <View style={[styles.fieldBox, { borderColor: border }, focused && !error && { backgroundColor: colors.surface }, !editable && { opacity: 0.6 }]}>
        {leading}
        <TextInput
          value={value}
          onChangeText={onChange}
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityHint={error}
          placeholder={placeholder}
          placeholderTextColor={colors.inkFaint}
          keyboardType={keyboardType ?? 'default'}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          autoFocus={autoFocus}
          secureTextEntry={secure && !reveal}
          onSubmitEditing={onSubmit}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          maxLength={maxLength}
          returnKeyType={returnKeyType}
          textContentType={textContentType}
          autoComplete={autoComplete}
          editable={editable}
          testID={testID}
          style={styles.fieldInput}
        />
        {suffix ? <Text style={styles.fieldSuffix}>{suffix}</Text> : null}
        {secure ? (
          <Pressable onPress={() => setReveal((r) => !r)} hitSlop={10} accessibilityRole="button" accessibilityLabel={reveal ? 'Hide password' : 'Show password'}>
            {reveal ? <EyeSlash size={20} color={colors.inkSoft} weight="bold" /> : <Eye size={20} color={colors.inkSoft} weight="bold" />}
          </Pressable>
        ) : null}
      </View>
      {error ? <InlineError message={error} /> : hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldTopLabel: { fontFamily: font.bodySemi, fontSize: 14, color: colors.ink, marginBottom: 6 },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: control.lg,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    backgroundColor: colors.paperWarm,
  },
  fieldInput: { flex: 1, minWidth: 0, fontFamily: font.bodyMedium, fontSize: 16.5, color: colors.ink, paddingVertical: 12, ...WEB_INPUT_RESET },
  fieldSuffix: { fontFamily: font.bodyMedium, fontSize: 14, color: colors.inkFaint },
  fieldHint: { ...typography.caption, marginTop: 6 },
});
