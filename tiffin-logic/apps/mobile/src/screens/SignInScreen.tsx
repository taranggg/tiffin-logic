import React, { useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../appState';
import { useAuth } from '../auth';
import { ErrorNote, Field, MascotSays, PrimaryButton, Screen, Tap, TextLink, TopBar, useShake } from '../components';
import { useFeedback } from '../feedback';
import { displayName } from '../format';
import { Check, Envelope, Password } from '../icons';
import { friendly } from '../logic/errors';
import { passwordStrength, validateEmail, validatePassword } from '../logic/validation';
import { colors, font, radius, space, type } from '../theme';

const PERKS = ['Every plan saved, ready to repeat', 'Your pantry on every device', 'Plan Chat to tweak your week', 'Share one plan with your family'];

const REASON_LINE: Record<string, string> = {
  chat: 'Plan Chat needs an account, so your changes are counted and saved.',
  pantry: 'Sign in to keep your pantry on every device.',
  household: 'Sign in to share one plan with your family.',
  history: 'Welcome back! Sign in to pick up where you left off.',
  save: 'Keep this plan and every week you make after it.',
};

/** Support screen: accounts exist so plans, pantry and chat can be saved. */
export function SignInScreen({ reason }: { reason?: string }) {
  const { signIn, signUp } = useAuth();
  const { back } = useApp();
  const { notify } = useFeedback();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState({ email: false, password: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [shakeX, shake] = useShake();
  const submitted = useRef(false);

  const emailError = validateEmail(email);
  const passwordError = validatePassword(password, mode);
  const strength = passwordStrength(password);

  const submit = async () => {
    submitted.current = true;
    setTouched({ email: true, password: true });
    if (emailError || passwordError) {
      shake();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signin') await signIn(email.trim().toLowerCase(), password);
      else await signUp(email.trim().toLowerCase(), password);
      notify(mode === 'signin' ? `Welcome back, ${displayName(email).split(' ')[0]}` : 'Account created. Your plans are safe now', 'success');
      back();
    } catch (e) {
      setError(e);
      shake();
      const f = friendly(e, mode);
      // A taken email is fixed by switching mode, so offer it right away.
      if (f.kind === 'input' && mode === 'signup' && /already/i.test(f.title)) setMode('signin');
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode(mode === 'signin' ? 'signup' : 'signin');
    setError(null);
    setTouched({ email: false, password: false });
  };

  return (
    <Screen
      testID="screen-signin"
      footer={
        <View style={{ gap: space.xs }}>
          <PrimaryButton
            title={mode === 'signin' ? 'Sign in' : 'Create account'}
            loadingTitle={mode === 'signin' ? 'Signing you in…' : 'Creating your account…'}
            onPress={() => void submit()}
            loading={busy}
            testID="signin-submit"
          />
          <TextLink title="Continue without an account" onPress={back} color={colors.inkSoft} />
        </View>
      }
    >
      {/* Nothing may overlap the top bar: an earlier hero sat over it and swallowed the back tap. */}
      <TopBar onBack={back} />

      <MascotSays
        mood={error ? 'oops' : mode === 'signin' ? 'wave' : 'cheer'}
        text={mode === 'signin' ? 'Your plans, kept.' : 'Make an account'}
        sub={mode === 'signin' ? REASON_LINE[reason ?? 'history'] ?? REASON_LINE.history : 'It takes ten seconds and keeps every week you plan.'}
        style={styles.says}
      />

      <View style={styles.perks}>
        {PERKS.map((p) => (
          <View key={p} style={styles.perk}>
            <View style={styles.perkTick}>
              <Check size={12} color={colors.ink} weight="bold" />
            </View>
            <Text style={styles.perkText}>{p}</Text>
          </View>
        ))}
      </View>

      {error ? <ErrorNote error={error} context={mode} /> : null}

      <Animated.View style={{ transform: [{ translateX: shakeX }] }}>
        <Field
          label="Email"
          value={email}
          onChange={setEmail}
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          placeholder="you@example.com"
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          returnKeyType="next"
          error={touched.email ? emailError : undefined}
          leading={<Envelope size={20} color={colors.inkSoft} />}
          maxLength={120}
          testID="email-input"
        />
        <Field
          label="Password"
          value={password}
          onChange={setPassword}
          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
          secure
          textContentType={mode === 'signup' ? 'newPassword' : 'password'}
          autoComplete={mode === 'signup' ? 'new-password' : 'password'}
          returnKeyType="go"
          onSubmit={() => void submit()}
          error={touched.password ? passwordError : undefined}
          leading={<Password size={20} color={colors.inkSoft} />}
          maxLength={72}
          testID="password-input"
        />
        {mode === 'signup' && password ? (
          <View style={styles.meter} accessibilityLabel={`Password strength: ${['', 'weak', 'okay', 'strong'][strength]}`}>
            {[1, 2, 3].map((n) => (
              <View key={n} style={[styles.meterBar, n <= strength && { backgroundColor: strength === 1 ? colors.red : strength === 2 ? colors.amber : colors.teal }]} />
            ))}
            <Text style={styles.meterText}>{['', 'Weak', 'Okay', 'Strong'][strength]}</Text>
          </View>
        ) : null}
      </Animated.View>

      <Tap onPress={switchMode} accessibilityRole="link" style={styles.switch} testID="switch-mode">
        <Text style={styles.switchText}>
          {mode === 'signin' ? 'New here? ' : 'Already have an account? '}
          <Text style={styles.switchLink}>{mode === 'signin' ? 'Create an account' : 'Sign in'}</Text>
        </Text>
      </Tap>
    </Screen>
  );
}

const styles = StyleSheet.create({
  says: { marginBottom: space.lg },
  perks: { gap: 6, marginBottom: space.lg, backgroundColor: colors.tealMist, borderRadius: radius.md, padding: space.md },
  perk: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  perkTick: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.tealSoft, alignItems: 'center', justifyContent: 'center' },
  perkText: { fontFamily: font.bodyMedium, fontSize: 14.5, color: colors.ink },
  meter: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -space.sm, marginBottom: space.md },
  meterBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  meterText: { ...type.caption, width: 52, textAlign: 'right' },
  switch: { alignSelf: 'flex-start', paddingVertical: space.sm },
  switchText: { fontFamily: font.body, fontSize: 14.5, color: colors.inkSoft },
  switchLink: { fontFamily: font.bodyBold, color: colors.tealDark },
});
