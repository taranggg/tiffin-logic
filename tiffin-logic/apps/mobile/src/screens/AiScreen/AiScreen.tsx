import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, type AiTurn } from '../../api';
import { useApp, useAuth, useBusy, useFeedback } from '../../providers';
import { Above, Avatar, BotAvatar, BrushShape, Sparkle, Empty, ErrorNote, Pan, Tomato, PrimaryButton, Tap, TextLink, Mascot, useTabBarSpace } from '../../components';
import { WEB_INPUT_RESET, colors, font, radius, space, type } from '../../theme';
import { displayName, rupees } from '../../utils';
import { ArrowRight, Barbell, Basket, ChatCircleDots, Check, Coins, Leaf, Lightning, Lock, Microphone, PaperPlaneTilt, X } from '../../constants';
import { LIMITS, validateChat } from '../../logic';
import { useReducedMotion, useVoice } from '../../hooks';

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

interface Turn {
  id: string;
  who: 'you' | 'ai';
  text: string;
  at: Date;
  applied?: string[];
  rejected?: string[];
  costBefore?: number;
  costAfter?: number;
}

/** Requests that cover what people actually ask, in their own words. */
const SUGGESTIONS: Array<{ label: string; message: string; fridge?: boolean; Icon: typeof Coins }> = [
  { label: 'Make it cheaper', message: 'make it cheaper', Icon: Coins },
  { label: 'More protein', message: 'I want more protein', Icon: Barbell },
  { label: 'Less cooking', message: 'quick 20 minute meals please, less cooking', Icon: Lightning },
  { label: 'No onion or garlic', message: 'no onion or garlic this week', Icon: Leaf },
  { label: 'Use what I have', message: 'paneer, rice, dal', fridge: true, Icon: Basket },
];

const clock = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/**
 * 06 · Plan chat — "Change the plan without starting over."
 * Every rupee shown is re-read from the plan the engine returned; the
 * assistant never supplies a number.
 */
export function AiScreen() {
  const { plan, setPlan, go } = useApp();
  const { user } = useAuth();
  const tabSpace = useTabBarSpace();
  // Signed out: the chat sits behind a dark scrim with the sign-in card on top. "Maybe later" lets you look around.
  const [gateDismissed, setGateDismissed] = useState(false);
  const gateOpen = !user && !gateDismissed;
  const { notify } = useFeedback();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useBusy(busy, 'Plan Chat is re-planning your week…');
  const [error, setError] = useState<{ e: unknown; text: string; fridge: boolean } | null>(null);
  const [inputError, setInputError] = useState<string | undefined>();
  const [usage, setUsage] = useState<{ used_today: number; limit: number } | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  useBusy(historyLoading, 'Loading your conversation…');
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const openedAt = useRef(new Date()).current;
  const voice = useVoice((text) => setMessage((m) => (m ? `${m} ${text}` : text)));

  // Pick the conversation back up where it was left.
  useEffect(() => {
    if (!user || !plan) return;
    let alive = true;
    setHistoryLoading(true);
    api
      .aiMessages(plan.id)
      .then((rows) => {
        if (!alive || rows.length === 0) return;
        setTurns(rows.map((r) => ({ id: r.id, who: r.role === 'user' ? 'you' : 'ai', text: r.text, at: new Date(r.created_at) })));
        scrollDown(false);
      })
      .catch(() => undefined)
      .finally(() => alive && setHistoryLoading(false));
    void api.aiUsage().then(setUsage).catch(() => setUsage(null));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, plan?.id]);

  const scrollDown = (animated = true) => requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated }));

  if (!plan) {
    return (
      <View style={styles.root} testID="screen-chat">
        <Empty
          art={<Pan size={110} />}
          title="Chat needs a plan"
          body="Once you have a week, ask for changes in your own words: cheaper, more protein, less cooking."
          action={<PrimaryButton title="Make my plan" onPress={() => go({ name: 'planner' })} />}
          style={{ flex: 1, justifyContent: 'center' }}
        />
      </View>
    );
  }

  const limitReached = !!usage && usage.used_today >= usage.limit;

  const send = async (text: string, fridge = false) => {
    if (busy || !user) return;
    const problem = validateChat(text);
    if (problem) {
      setInputError(problem);
      return;
    }
    if (limitReached) {
      notify("You've used today's changes. They reset tomorrow.", 'warning');
      return;
    }
    const clean = text.trim();
    setBusy(true);
    setError(null);
    setInputError(undefined);
    setMessage('');
    const costBefore = Math.round(plan.budget.total_eaten_cost_inr);
    setTurns((t) => [...t, { id: `u-${Date.now()}`, who: 'you', text: clean, at: new Date() }]);
    scrollDown();
    try {
      const turn: AiTurn = fridge ? await api.aiFridge(plan.id, clean) : await api.aiChat(plan.id, clean);
      const costAfter = Math.round(turn.plan.budget.total_eaten_cost_inr);
      setTurns((t) => [
        ...t,
        { id: `a-${Date.now()}`, who: 'ai', text: turn.reply, at: new Date(), applied: turn.applied, rejected: turn.rejected, costBefore, costAfter },
      ]);
      setPlan(turn.plan);
      if (turn.applied.length > 0) notify(costAfter < costBefore ? `Plan updated. You save ${rupees(costBefore - costAfter)}` : 'Plan updated', 'success');
      void api.aiUsage().then(setUsage).catch(() => undefined);
    } catch (e) {
      // Keep their words so "Try again" is one tap, not retyping.
      setTurns((t) => t.slice(0, -1));
      setError({ e, text: clean, fridge });
      setMessage(clean);
    } finally {
      setBusy(false);
      scrollDown();
    }
  };

  const me = displayName(user?.email);
  const remaining = LIMITS.chatMax - message.length;
  const canSend = !!user && !busy && !!message.trim() && remaining >= 0;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID="screen-chat">
      <View style={styles.inner}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headIcon}>
            <ChatCircleDots size={32} color={colors.ink} />
            <View style={styles.headDot} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headTitle} accessibilityRole="header">
              Plan Chat
            </Text>
            <Text style={styles.headSub}>Change, tweak or ask anything about your plan.</Text>
          </View>
          <View style={{ marginTop: -10 }}>
            <Sparkle size={18} flip style={{ position: 'absolute', left: -14, top: 0 }} />
            <Pan size={70} />
          </View>
        </View>

        <ScrollView
          ref={scrollRef as never}
          // Signed out: the thread is a preview — dimmed and not tappable.
          style={!user ? styles.locked : undefined}
          pointerEvents={user ? 'auto' : 'none'}
          importantForAccessibility={user ? 'auto' : 'no-hide-descendants'}
          contentContainerStyle={styles.thread} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* Opening message — what the plan costs right now */}
          <AiBubble at={openedAt}>
            This plan is <Text style={styles.bold}>{rupees(plan.budget.total_eaten_cost_inr)}</Text> for {plan.meals.length} meals
            {plan.budget.fits_budget ? `, with ${rupees(plan.budget.money_left_inr)} to spare.` : `, ${rupees(Math.abs(plan.budget.gap_inr))} over budget.`} Tell me what to change and I will re-plan it for you.
          </AiBubble>



          {turns.map((turn) =>
            turn.who === 'you' ? (
              <View key={turn.id} style={styles.youRow}>
                <View style={styles.youBubble}>
                  <Text style={styles.youText}>{turn.text}</Text>
                  <Text style={styles.time}>{clock(turn.at)}</Text>
                </View>
                <Avatar name={me} size={34} />
              </View>
            ) : (
              <View key={turn.id} style={{ gap: space.sm }}>
                <AiBubble at={turn.at}>{turn.text}</AiBubble>
                {typeof turn.costAfter === 'number' && typeof turn.costBefore === 'number' && turn.costBefore !== turn.costAfter ? (
                  <CostImpact before={turn.costBefore} after={turn.costAfter} />
                ) : null}
                {turn.applied && turn.applied.length > 0 ? (
                  <View style={styles.applied}>
                    {turn.applied.slice(0, 3).map((line) => (
                      <View key={line} style={styles.appliedRow}>
                        <Check size={14} color={colors.tealDark} weight="bold" />
                        <Text style={styles.appliedLine}>{line}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {turn.rejected && turn.rejected.length > 0 ? (
                  <View style={styles.appliedRow}>
                    <X size={14} color={colors.redDark} weight="bold" />
                    <Text style={styles.rejected}>Could not do: {turn.rejected[0]}</Text>
                  </View>
                ) : null}
              </View>
            ),
          )}


          {error ? <ErrorNote error={error.e} context="chat" onRetry={() => void send(error.text, error.fridge)} /> : null}

          {/* Suggestions */}
          <Text style={styles.tryLabel}>{turns.length > 0 ? 'Try something else?' : 'Try one of these'}</Text>
          <View style={styles.chips}>
            {SUGGESTIONS.map(({ label, message: m, fridge, Icon }) => (
              <Tap
                key={label}
                onPress={() => void send(m, fridge)}
                disabled={!user || busy || limitReached}
                accessibilityLabel={label}
                scaleTo={0.92}
                style={[styles.chip, (!user || busy || limitReached) && { opacity: 0.45 }]}
              >
                <Icon size={15} color={colors.amberDark} weight="fill" />
                <Text style={styles.chipText}>{label}</Text>
              </Tap>
            ))}
          </View>
          {usage ? (
            <Text style={[styles.usage, limitReached && { color: colors.redDark }]}>
              {limitReached ? 'No changes left today. They reset tomorrow.' : `${usage.used_today} of ${usage.limit} changes used today`}
            </Text>
          ) : null}
        </ScrollView>

        {/* Composer — or, signed out, the one thing you can do here. */}
        {!user ? (
          <View style={[styles.signBar, tabSpace ? { paddingBottom: tabSpace - 4 } : null]}>
            <View style={styles.signBarText}>
              <View style={styles.signBarIcon}>
                <Lock size={18} color={colors.tealDark} weight="bold" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.signBarTitle}>Chat is for members</Text>
                <Text style={styles.signBarSub}>Sign in to change your plan by chatting.</Text>
              </View>
            </View>
            <PrimaryButton title="Sign in to chat" onPress={() => go({ name: 'signin', reason: 'chat' })} compact testID="chat-signin-bar" style={{ alignSelf: 'stretch' }} />
          </View>
        ) : (
        <View style={[styles.composerWrap, tabSpace ? { paddingBottom: tabSpace - 8 } : null]}>
          <Tomato size={42} style={styles.tomato} />
          <View style={{ flex: 1 }}>
            <View style={[styles.composer, !!inputError && { borderColor: colors.red }]}>
              <TextInput
                value={message}
                onChangeText={(t) => {
                  setMessage(t);
                  if (inputError) setInputError(undefined);
                }}
                accessibilityLabel="Message"
                placeholder={voice.listening ? 'Listening…' : user ? 'Ask anything…' : 'Sign in to chat'}
                placeholderTextColor={colors.inkFaint}
                editable={!!user && !busy}
                onSubmitEditing={() => void send(message)}
                style={styles.input}
                returnKeyType="send"
                maxLength={LIMITS.chatMax + 20}
                testID="chat-input"
              />
              {voice.supported && user ? (
                <Tap
                  onPress={voice.listening ? voice.stop : voice.start}
                  accessibilityLabel={voice.listening ? 'Stop listening' : 'Speak your message'}
                  scaleTo={0.85}
                  style={[styles.mic, voice.listening && { backgroundColor: colors.redSoft }]}
                >
                  <Microphone size={20} color={voice.listening ? colors.red : colors.ink} weight={voice.listening ? 'fill' : 'bold'} />
                </Tap>
              ) : null}
            </View>
            {inputError ? (
              <Text style={styles.inputError}>{inputError}</Text>
            ) : remaining < 60 ? (
              <Text style={[styles.counter, remaining < 0 && { color: colors.redDark }]}>{remaining < 0 ? `${-remaining} characters too long` : `${remaining} characters left`}</Text>
            ) : null}
          </View>
          <Tap onPress={() => void send(message)} disabled={!canSend} style={[styles.send, !canSend && { opacity: 0.4 }]} accessibilityLabel="Send" scaleTo={0.85} testID="chat-send">
            <PaperPlaneTilt size={22} color={colors.white} weight="fill" />
          </Tap>
        </View>
        )}
      </View>
      {gateOpen ? <SignInGate onSignIn={() => go({ name: 'signin', reason: 'chat' })} onLater={() => setGateDismissed(true)} /> : null}
    </KeyboardAvoidingView>
  );
}

/** Dark scrim over the chat, and the sign-in card rising out of it. */
function SignInGate({ onSignIn, onLater }: { onSignIn: () => void; onLater: () => void }) {
  const reduced = useReducedMotion();
  const v = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) return;
    Animated.timing(v, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [v, reduced]);
  const later = () => {
    if (reduced) return onLater();
    Animated.timing(v, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: Platform.OS !== 'web' }).start(onLater);
  };
  return (
    <View style={StyleSheet.absoluteFill} testID="chat-gate">
      <Animated.View style={[styles.scrim, { opacity: v }]} />
      <View style={styles.gateCenter} pointerEvents="box-none">
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.gateCard,
            {
              opacity: v,
              transform: [
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
                { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
              ],
            },
          ]}
        >
          <View style={styles.gateArt}>
            <View style={styles.gatePlate} />
            <Mascot mood="wave" size={74} />
          </View>
          <View style={styles.gateLock}>
            <Lock size={14} color={colors.tealDark} weight="bold" />
            <Text style={styles.gateLockText}>Members only</Text>
          </View>
          <Text style={styles.gateTitle} accessibilityRole="header">
            Chat with Tiffin Buddy
          </Text>
          <Text style={styles.gateBody}>Ask for cheaper meals, more protein or less cooking, and I re-plan your week. Sign in so your changes are saved to your account.</Text>
          <PrimaryButton title="Sign in to chat" onPress={onSignIn} testID="chat-signin" style={{ alignSelf: 'stretch', marginTop: space.lg }} />
          <TextLink title="Maybe later" onPress={later} testID="chat-later" />
        </Animated.View>
      </View>
    </View>
  );
}

function AiBubble({ children, at }: { children: React.ReactNode; at: Date }) {
  return (
    <View style={styles.aiRow}>
      <BotAvatar />
      <View style={styles.aiBubble}>
        <Text style={styles.aiText}>{children}</Text>
        <Text style={styles.time}>{clock(at)}</Text>
      </View>
    </View>
  );
}

/** Before → after, then the saving, on a teal brush band. */
function CostImpact({ before, after }: { before: number; after: number }) {
  const saved = before - after;
  return (
    <View style={styles.impact} accessibilityLabel={`Plan cost ${rupees(before)} to ${rupees(after)}`}>
      <BrushShape color={colors.tealSoft} variant={2} />
      <Sparkle size={22} style={{ position: 'absolute', right: -2, top: -14 }} />
      <Above style={{ marginRight: space.sm }}>
        <Coins size={30} color={colors.amber} weight="fill" />
      </Above>
      <View style={{ flex: 1 }}>
        <View style={styles.impactRow}>
          <Text style={styles.impactLabel}>This plan</Text>
          <Text style={styles.impactOld}>{rupees(before)}</Text>
          <Above>
            <ArrowRight size={16} color={colors.ink} weight="bold" />
          </Above>
          <Text style={styles.impactNew}>{rupees(after)}</Text>
        </View>
        <View style={styles.impactRule} />
        <View style={styles.impactRow}>
          <Text style={[styles.impactLabel, { flex: 1 }]}>{saved > 0 ? 'You save' : 'It costs more by'}</Text>
          <View style={[styles.savePill, saved <= 0 && { backgroundColor: colors.redSoft }]}>
            <Text style={styles.saveText}>{rupees(Math.abs(saved))}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  inner: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingHorizontal: space.gutter, paddingTop: space.xl },
  headIcon: { marginTop: 4 },
  headDot: { position: 'absolute', right: -1, top: 1, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.red, borderWidth: 1.5, borderColor: colors.paper },
  headTitle: { ...type.display, fontSize: 28 },
  headSub: { ...type.small },

  thread: { paddingHorizontal: space.gutter, paddingTop: space.lg, paddingBottom: space.xl, gap: space.md },

  youRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'flex-end', gap: space.sm },
  youBubble: { maxWidth: '78%', backgroundColor: colors.tealSoft, borderRadius: 18, borderTopRightRadius: 6, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 },
  youText: { fontFamily: font.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },

  aiRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  aiBubble: { maxWidth: '82%', backgroundColor: colors.amberMist, borderRadius: 18, borderTopLeftRadius: 6, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 },
  aiText: { fontFamily: font.bodyMedium, fontSize: 15, lineHeight: 21, color: colors.ink },
  bold: { fontFamily: font.bodyBold },
  time: { fontFamily: font.body, fontSize: 11, color: colors.inkFaint, marginTop: 2, alignSelf: 'flex-end' },

  scrim: { ...FILL, backgroundColor: 'rgba(1, 22, 39, 0.62)' },
  gateCenter: { ...FILL, alignItems: 'center', justifyContent: 'center', padding: space.gutter, paddingBottom: space.gutter + 60 },
  gateCard: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg + 6,
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.md,
    boxShadow: '0px 24px 48px rgba(1, 22, 39, 0.35)',
  },
  gateArt: { width: 104, height: 96, alignItems: 'center', justifyContent: 'flex-end' },
  gatePlate: { position: 'absolute', bottom: 4, width: 96, height: 96, borderRadius: 48, backgroundColor: colors.amberSoft },
  gateLock: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.tealMist, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, marginTop: space.sm },
  gateLockText: { fontFamily: font.bodyBold, fontSize: 12, color: colors.tealDark, letterSpacing: 0.3 },
  gateTitle: { ...type.h2, fontSize: 24, textAlign: 'center' },
  gateBody: { ...type.body, textAlign: 'center' },

  locked: { opacity: 0.35 },
  signBar: {
    gap: space.md,
    paddingHorizontal: space.gutter,
    paddingTop: space.lg,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg + 4,
    borderTopRightRadius: radius.lg + 4,
    boxShadow: '0px -8px 24px rgba(1, 22, 39, 0.10)',
  },
  signBarText: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  signBarIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.tealMist, alignItems: 'center', justifyContent: 'center' },
  signBarTitle: { fontFamily: font.bodyBold, fontSize: 16, color: colors.ink },
  signBarSub: { ...type.small },

  impact: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, marginLeft: 20 },
  impactRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  impactLabel: { fontFamily: font.bodySemi, fontSize: 14.5, color: colors.ink, flex: 1 },
  impactOld: { fontFamily: font.bodySemi, fontSize: 14, color: colors.inkSoft, textDecorationLine: 'line-through', textDecorationColor: colors.red },
  impactNew: { ...type.moneySm, fontSize: 18 },
  impactRule: { height: 1, backgroundColor: 'rgba(1,22,39,0.12)', marginVertical: 7 },
  savePill: { backgroundColor: colors.teal, borderRadius: radius.xs, paddingHorizontal: 10, paddingVertical: 3 },
  saveText: { ...type.moneySm },

  applied: { marginLeft: 42, gap: 2 },
  appliedRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 42 },
  appliedLine: { fontFamily: font.body, fontSize: 13, color: colors.tealDark, lineHeight: 18, flex: 1 },
  rejected: { fontFamily: font.body, fontSize: 13, color: colors.redDark, flex: 1 },

  tryLabel: { fontFamily: font.bodySemi, fontSize: 14, color: colors.ink, marginTop: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    minHeight: 36,
    backgroundColor: colors.surface,
  },
  chipText: { fontFamily: font.bodySemi, fontSize: 13.5, color: colors.ink },
  usage: { ...type.caption },

  composerWrap: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingLeft: 56, paddingRight: space.gutter, paddingTop: space.sm, paddingBottom: space.md, borderTopWidth: 1, borderTopColor: colors.lineSoft },
  tomato: { position: 'absolute', left: 8, top: 10 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingLeft: space.lg,
    paddingRight: 6,
    minHeight: 48,
  },
  input: { flex: 1, minWidth: 0, fontFamily: font.body, fontSize: 15.5, color: colors.ink, paddingVertical: 10, ...WEB_INPUT_RESET },
  mic: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.teal, alignItems: 'center', justifyContent: 'center' },
  counter: { ...type.caption, marginTop: 4, marginLeft: space.lg },
  inputError: { fontFamily: font.bodyMedium, fontSize: 12.5, color: colors.redDark, marginTop: 4, marginLeft: space.lg },
});
