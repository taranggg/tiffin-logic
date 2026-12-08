import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../api';
import { useApp, useAuth, useFeedback, useProfile } from '../../providers';
import { ErrorNote, Field, MascotSays, PrimaryButton, Screen, Tap, TextLink, TopBar } from '../../components';
import { useShake } from '../../hooks';
import { displayName } from '../../utils';
import { Check, Envelope, Password } from '../../constants';
import { LIMITS, friendly, passwordStrength, validateEmail, validateOtp, validatePassword } from '../../logic';
import { colors, font, radius, space, type } from '../../theme';

const PERKS = [
  'Every plan saved, ready to repeat',
  'Your pantry on every device',
  'Plan Chat to tweak your week',
  'Share one plan with your family',
];

const REASON_LINE: Record<string, string> = {
  chat: 'Plan Chat needs an account, so your changes are counted and saved.',
  pantry: 'Sign in to keep your pantry on every device.',
  household: 'Sign in to share one plan with your family.',
  history: 'Welcome back! Sign in to pick up where you left off.',
  save: 'Keep this plan and every week you make after it.',
};

/** Support screen: accounts exist so plans, pantry and chat can be saved. */
export function SignInScreen({ reason }: { reason?: string }) {
  const { signIn, signUp, sendOtp, verifyOtp } = useAuth();
  const { back, replace } = useApp();
  const { notify } = useFeedback();
  const profile = useProfile();

  /**
   * Signed in. A new account (or one that never finished setup) goes on to
   * account setup in place of this screen; everyone else returns to where they were.
   */
  const done = async (welcome: (name: string | null) => string) => {
    const mine = await profile.refresh();
    if (mine && !mine.onboarded) {
      notify(welcome(null), 'success');
      replace({ name: 'setup' });
      return;
    }
    notify(welcome(mine?.full_name?.split(' ')[0] ?? null), 'success');
    back();
  };
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState({ email: false, password: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [shakeX, shake] = useShake();
  const submitted = useRef(false);

  // Email code: one flow for new and returning people, no password needed.
  const [method, setMethod] = useState<'password' | 'code'>('password');
  const [code, setCode] = useState('');
  const [codeStep, setCodeStep] = useState<'email' | 'code'>('email');
  const [sentTo, setSentTo] = useState('');
  const [resendIn, setResendIn] = useState(0);
  // Shown only after a Verify attempt: the field is focused on arrival, so a blur rule nags too early.
  const [codeTouched, setCodeTouched] = useState(false);
  // 'signup' = confirming a new password account; its code is re-sent differently.
  const [purpose, setPurpose] = useState<'signin' | 'signup'>('signin');
  const codeError = validateOtp(code);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  /** Moves to the code step for `to`, e.g. after sign-up emailed a confirmation code. */
  const showCodeStep = (to: string, why: 'signin' | 'signup') => {
    setPurpose(why);
    setSentTo(to);
    setCode('');
    setCodeTouched(false);
    setMethod('code');
    setCodeStep('code');
    setResendIn(LIMITS.otpResendSeconds);
  };

  const requestCode = async () => {
    const onCode = codeStep === 'code';
    // A resend goes to the address already shown; a first send uses the field.
    const to = onCode ? sentTo : email.trim().toLowerCase();
    if (!onCode) {
      setTouched((t) => ({ ...t, email: true }));
      if (emailError) {
        shake();
        return;
      }
    }
    const why = onCode ? purpose : 'signin';
    setBusy(true);
    setError(null);
    try {
      await sendOtp(to, why);
      showCodeStep(to, why);
      notify(`Code sent to ${to}`, 'success');
    } catch (e) {
      setError(e);
      shake();
    } finally {
      setBusy(false);
    }
  };

  const confirmCode = async (value = code) => {
    if (validateOtp(value)) {
      setCodeTouched(true);
      shake();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await verifyOtp(sentTo, value.replace(/\s/g, ''));
      await done((name) =>
        purpose === 'signup'
          ? 'Email confirmed. Now a few quick questions'
          : `Welcome, ${name ?? displayName(sentTo).split(' ')[0]}`,
      );
    } catch (e) {
      setError(e);
      setCode('');
      shake();
    } finally {
      setBusy(false);
    }
  };

  const onCodeChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, LIMITS.otpLength);
    setCode(digits);
    if (codeTouched) setCodeTouched(false);
    // A complete code signs in without another tap.
    if (digits.length === LIMITS.otpLength && !busy) void confirmCode(digits);
  };

  const changeEmail = () => {
    setCodeStep('email');
    setPurpose('signin');
    // A new account being confirmed goes back to the form it came from.
    if (purpose === 'signup') setMethod('password');
    setCode('');
    setError(null);
  };

  const pickMethod = (next: 'password' | 'code') => {
    if (next === method) return;
    setMethod(next);
    setCodeStep('email');
    setPurpose('signin');
    setError(null);
  };

  const byCode = method === 'code';
  const onCodeStep = byCode && codeStep === 'code';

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
    const to = email.trim().toLowerCase();
    try {
      if (mode === 'signin') await signIn(to, password);
      else if ((await signUp(to, password)) === 'verify') {
        showCodeStep(to, 'signup');
        notify(`We emailed a code to ${to} to confirm your account`, 'success');
        return;
      }
      await done((name) =>
        mode === 'signin'
          ? `Welcome back, ${name ?? displayName(email).split(' ')[0]}`
          : 'Account created. Now a few quick questions',
      );
    } catch (e) {
      // Right password, email never confirmed: send a fresh code and ask for it.
      if (mode === 'signin' && e instanceof ApiError && e.status === 403 && /confirm your email/i.test(e.message)) {
        try {
          await sendOtp(to, 'signup');
          showCodeStep(to, 'signup');
          notify(`Confirm your email first. We sent a code to ${to}`, 'success');
          return;
        } catch (resendError) {
          e = resendError;
        }
      }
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
      focus
      footer={
        <View style={{ gap: space.xs }}>
          <PrimaryButton
            title={
              byCode
                ? onCodeStep
                  ? 'Verify and sign in'
                  : 'Email me a code'
                : mode === 'signin'
                  ? 'Sign in'
                  : 'Create account'
            }
            loadingTitle={
              byCode
                ? onCodeStep
                  ? 'Checking your code…'
                  : 'Sending your code…'
                : mode === 'signin'
                  ? 'Signing you in…'
                  : 'Creating your account…'
            }
            onPress={() => void (byCode ? (onCodeStep ? confirmCode() : requestCode()) : submit())}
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
        text={byCode || mode === 'signin' ? 'Your plans, kept.' : 'Make an account'}
        sub={
          byCode
            ? 'We email you a code. No password to remember, and new here works too.'
            : mode === 'signin'
              ? (REASON_LINE[reason ?? 'history'] ?? REASON_LINE.history)
              : 'It takes ten seconds and keeps every week you plan.'
        }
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

      <View style={styles.methods} accessibilityRole="tablist">
        {(
          [
            { key: 'password', label: 'Password', Icon: Password },
            { key: 'code', label: 'Email code', Icon: Envelope },
          ] as const
        ).map(({ key, label, Icon }) => {
          const on = method === key;
          return (
            <Tap
              key={key}
              onPress={() => pickMethod(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[styles.method, on && styles.methodOn]}
              testID={`method-${key}`}
            >
              <Icon size={18} color={on ? colors.tealDark : colors.inkSoft} weight={on ? 'fill' : 'regular'} />
              <Text style={[styles.methodText, on && styles.methodTextOn]}>{label}</Text>
            </Tap>
          );
        })}
      </View>

      {error ? <ErrorNote error={error} context={byCode ? 'otp' : mode} /> : null}

      {onCodeStep ? (
        <Animated.View style={{ transform: [{ translateX: shakeX }] }}>
          <View style={styles.sentRow}>
            <Text style={styles.sentText}>
              Code sent to <Text style={styles.sentTo}>{sentTo}</Text>
            </Text>
            <TextLink title="Change" onPress={changeEmail} testID="otp-change" />
          </View>
          <Field
            label="Code from the email"
            value={code}
            onChange={onCodeChange}
            placeholder={'12345678'.slice(0, LIMITS.otpLength)}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            autoFocus
            returnKeyType="go"
            onSubmit={() => void confirmCode()}
            error={codeTouched ? codeError : undefined}
            hint="Not there? Check spam or promotions."
            leading={<Password size={20} color={colors.inkSoft} />}
            maxLength={LIMITS.otpLength}
            testID="otp-input"
          />
          <Tap
            onPress={() => void requestCode()}
            disabled={resendIn > 0 || busy}
            accessibilityRole="button"
            style={styles.switch}
            testID="otp-resend"
          >
            <Text style={styles.switchText}>
              {resendIn > 0 ? (
                `Send a new code in ${resendIn}s`
              ) : (
                <Text style={styles.switchLink}>Send a new code</Text>
              )}
            </Text>
          </Tap>
        </Animated.View>
      ) : (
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
            returnKeyType={byCode ? 'send' : 'next'}
            onSubmit={byCode ? () => void requestCode() : undefined}
            error={touched.email ? emailError : undefined}
            leading={<Envelope size={20} color={colors.inkSoft} />}
            maxLength={120}
            testID="email-input"
          />
          {byCode ? null : (
            <Field
              label="Password"
              value={password}
              onChange={setPassword}
              onBlur={() => setTouched((t) => ({ ...t, password: true }))}
              placeholder={mode === 'signup' ? `At least ${LIMITS.passwordMin} characters` : 'Your password'}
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
          )}
          {!byCode && mode === 'signup' && password ? (
            <View
              style={styles.meter}
              accessibilityLabel={`Password strength: ${['', 'weak', 'okay', 'strong'][strength]}`}
            >
              {[1, 2, 3].map((n) => (
                <View
                  key={n}
                  style={[
                    styles.meterBar,
                    n <= strength && {
                      backgroundColor: strength === 1 ? colors.red : strength === 2 ? colors.amber : colors.teal,
                    },
                  ]}
                />
              ))}
              <Text style={styles.meterText}>{['', 'Weak', 'Okay', 'Strong'][strength]}</Text>
            </View>
          ) : null}
        </Animated.View>
      )}

      {byCode ? null : (
        <Tap onPress={switchMode} accessibilityRole="link" style={styles.switch} testID="switch-mode">
          <Text style={styles.switchText}>
            {mode === 'signin' ? 'New here? ' : 'Already have an account? '}
            <Text style={styles.switchLink}>{mode === 'signin' ? 'Create an account' : 'Sign in'}</Text>
          </Text>
        </Tap>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  says: { marginBottom: space.lg },
  perks: {
    gap: 6,
    marginBottom: space.lg,
    backgroundColor: colors.tealMist,
    borderRadius: radius.md,
    padding: space.md,
  },
  perk: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  perkTick: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  perkText: { fontFamily: font.bodyMedium, fontSize: 14.5, color: colors.ink },
  meter: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -space.sm, marginBottom: space.md },
  meterBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  meterText: { ...type.caption, width: 52, textAlign: 'right' },
  methods: {
    flexDirection: 'row',
    gap: space.xs,
    padding: 4,
    marginBottom: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.line,
  },
  method: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.sm,
  },
  methodOn: { backgroundColor: colors.surface },
  methodText: { fontFamily: font.bodySemi, fontSize: 14.5, color: colors.inkSoft },
  methodTextOn: { color: colors.tealDark },
  sentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
  sentText: { fontFamily: font.body, fontSize: 14.5, color: colors.inkSoft, flexShrink: 1 },
  sentTo: { fontFamily: font.bodyBold, color: colors.ink },
  switch: { alignSelf: 'flex-start', paddingVertical: space.sm },
  switchText: { fontFamily: font.body, fontSize: 14.5, color: colors.inkSoft },
  switchLink: { fontFamily: font.bodyBold, color: colors.tealDark },
});
