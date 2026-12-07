import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, type AiTurn, type PlusFeature } from '../../api';
import { useApp, useAuth, useFeedback, usePlus } from '../../providers';
import { Avatar, BotAvatar, Sparkle, ErrorNote, Pan, Tomato, PrimaryButton, Tap, TextLink, Mascot, useTabBarSpace } from '../../components';
import { WEB_INPUT_RESET, colors, font, radius, space, type } from '../../theme';
import { displayName, rupees } from '../../utils';
import { ArrowRight, Barbell, Basket, ChatCircleDots, Check, Coins, Crown, Jar, Leaf, Lightning, Lock, Microphone, PaperPlaneTilt, ShoppingCart, SpeakerHigh, SpeakerSlash, X } from '../../constants';
import { LIMITS, isTab, lockedFeature, todayInPlan, validateChat } from '../../logic';
import { useReducedMotion, useSpeak, useVoice, voiceLang } from '../../hooks';
import { useClientActions } from './useClientActions';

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
  /** Part of the request needed Plus: show the upgrade card. */
  plus?: PlusFeature;
}

const PLUS_NUDGE: Record<PlusFeature, string> = {
  ai_more: 'Plus gives you ten times the daily requests.',
  fridge_replan: 'With Plus I re-plan this week around what you have.',
  long_plans: 'Plus plans 14 or 30 days at once.',
  unlimited_history: 'Plus keeps every week you plan.',
  household: 'Plus shares one plan with your family.',
  voice_replies: 'With Plus I read my replies out loud.',
};

type Suggestion = { label: string; message: string; fridge?: boolean; Icon: typeof Coins };

/** Requests that cover what people actually ask, in their own words. */
const PLAN_SUGGESTIONS: Suggestion[] = [
  { label: 'Make it cheaper', message: 'make it cheaper', Icon: Coins },
  { label: 'More protein', message: 'I want more protein', Icon: Barbell },
  { label: 'Less cooking', message: 'quick 20 minute meals please, less cooking', Icon: Lightning },
  { label: 'No onion or garlic', message: 'no onion or garlic this week', Icon: Leaf },
  { label: "What's for dinner?", message: "what's for dinner today?", Icon: ChatCircleDots },
  { label: 'Add to shopping list', message: 'add 1 kg sugar to my shopping list', Icon: ShoppingCart },
  { label: 'Use what I have', message: 'paneer, rice, dal', fridge: true, Icon: Basket },
];

/** With no plan yet: start one, or use the rest of the app by chat. */
const START_SUGGESTIONS: Suggestion[] = [
  { label: 'Plan my week', message: 'make me a veg plan for ₹1000 a week', Icon: Coins },
  { label: 'Add to pantry', message: 'add 2 kg rice and 1 kg atta to my pantry', Icon: Jar },
  { label: 'Add to shopping list', message: 'add 1 kg sugar to my shopping list', Icon: ShoppingCart },
  { label: 'What can you do?', message: 'what can you do?', Icon: ChatCircleDots },
];

const clock = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/**
 * 06 · Plan chat — "Change the plan without starting over."
 * Every rupee shown is re-read from the plan the engine returned; the
 * assistant never supplies a number.
 */
export function AiScreen() {
  const { plan, setPlan, go, tab, setPantry, prices, settings } = useApp();
  const { user } = useAuth();
  const plus = usePlus();
  const runActions = useClientActions();
  const tabSpace = useTabBarSpace();
  // Signed out: the chat sits behind a dark scrim with the sign-in card on top. "Maybe later" lets you look around.
  const [gateDismissed, setGateDismissed] = useState(false);
  const gateOpen = !user && !gateDismissed;
  const { notify } = useFeedback();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState('');
  // While a reply is on its way the thread shows a typing bubble, like any
  // chat app: no full-screen loader, and you can keep reading or typing.
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ e: unknown; text: string; fridge: boolean } | null>(null);
  const [inputError, setInputError] = useState<string | undefined>();
  const [usage, setUsage] = useState<{ used_today: number; limit: number } | null>(null);
  // Spoken replies are a Plus feature; on by default once it is unlocked.
  const [speakOn, setSpeakOn] = useState(true);
  const speaker = useSpeak(settings.lang ?? 'en');
  const canSpeak = plus.has('voice_replies') && speakOn;
  const [historyLoading, setHistoryLoading] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const openedAt = useRef(new Date()).current;
  // Say it and it is sent: no typing, no extra tap.
  const voice = useVoice((text) => void send(text, false, true), voiceLang(settings.lang));
  useEffect(() => {
    if (!voice.error) return;
    notify(
      voice.error === 'permission'
        ? 'Allow the microphone for Tiffin Logic to talk to Tiffin Buddy.'
        : voice.error === 'no-speech'
          ? 'I did not hear anything. Tap the mic and try again.'
          : 'Voice did not work just now. You can type instead.',
      'info',
    );
  }, [voice.error, notify]);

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

  const limitReached = !!usage && usage.used_today >= usage.limit;

  const send = async (text: string, fridge = false, _spoken = false) => {
    if (busy || !user) return;
    if (fridge && !plus.has('fridge_replan')) {
      go({ name: 'plus', feature: 'fridge_replan' });
      return;
    }
    const problem = validateChat(text);
    if (problem) {
      setInputError(problem);
      return;
    }
    if (limitReached) {
      notify(plus.isPlus ? "You've used today's requests. They reset tomorrow." : "You've used today's free requests. Plus gives you ten times as many.", 'warning');
      return;
    }
    const clean = text.trim();
    setBusy(true);
    setError(null);
    setInputError(undefined);
    setMessage('');
    const costBefore = plan ? Math.round(plan.budget.total_eaten_cost_inr) : undefined;
    setTurns((t) => [...t, { id: `u-${Date.now()}`, who: 'you', text: clean, at: new Date() }]);
    scrollDown();
    try {
      const today = plan ? todayInPlan(plan, new Date()) : null;
      const context = { ...(today?.phase === 'during' ? { today_day: today.day } : {}), ...(Object.keys(prices).length ? { prices } : {}) };
      const turn: AiTurn =
        fridge && plan ? await api.aiFridge(plan.id, clean) : await api.aiChat(plan?.id ?? null, clean, context);
      const planChanged = !!turn.plan && (turn.plan.id !== plan?.id || JSON.stringify(turn.plan.input) !== JSON.stringify(plan?.input) || JSON.stringify(turn.plan.meals) !== JSON.stringify(plan?.meals));
      const costAfter = turn.plan && turn.plan.id === plan?.id ? Math.round(turn.plan.budget.total_eaten_cost_inr) : undefined;
      setTurns((t) => [
        ...t,
        { id: `a-${Date.now()}`, who: 'ai', text: turn.reply, at: new Date(), applied: turn.applied, rejected: turn.rejected, costBefore, costAfter, plus: turn.plus_required },
      ]);
      if (turn.plan && planChanged) setPlan(turn.plan);
      if (turn.pantry) setPantry(Object.fromEntries(turn.pantry.map((r) => [r.ingredient_id, r.qty_g])));
      if (planChanged && typeof costAfter === 'number' && typeof costBefore === 'number') {
        notify(costAfter < costBefore ? `Plan updated. You save ${rupees(costBefore - costAfter)}` : 'Plan updated', 'success');
      }
      if (canSpeak) speaker.speak(turn.reply);
      const next = await runActions(turn.client_actions ?? [], turn.plan ?? plan);
      if (next) {
        // Let the reply be read before the screen changes.
        setTimeout(() => (isTab(next.name) ? tab(next.name) : go(next)), 900);
      }
      void api.aiUsage().then(setUsage).catch(() => undefined);
    } catch (e) {
      const feature = lockedFeature(e);
      if (feature) {
        // Locked, not broken: answer in the thread and offer Plus.
        setTurns((t) => [
          ...t,
          { id: `a-${Date.now()}`, who: 'ai', text: e instanceof Error ? e.message : 'That is part of Plus.', at: new Date(), plus: feature },
        ]);
      } else {
        // Keep their words so "Try again" is one tap, not retyping.
        setTurns((t) => t.slice(0, -1));
        setError({ e, text: clean, fridge });
        setMessage(clean);
      }
    } finally {
      setBusy(false);
      scrollDown();
    }
  };

  const me = displayName(user?.email);
  const remaining = LIMITS.chatMax - message.length;
  const canSend = !!user && !busy && !!message.trim() && remaining >= 0;
  const suggestions = plan ? PLAN_SUGGESTIONS : START_SUGGESTIONS;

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
            <Text style={styles.headSub}>Plan, shop, stock the pantry or ask anything. Type or just say it.</Text>
          </View>
          {user ? (
            <Tap
              onPress={() => {
                if (!plus.has('voice_replies')) return go({ name: 'plus', feature: 'voice_replies' });
                if (speakOn) speaker.stop();
                setSpeakOn((v) => !v);
              }}
              accessibilityLabel={canSpeak ? 'Turn spoken replies off' : 'Turn spoken replies on'}
              scaleTo={0.85}
              style={styles.speak}
              testID="chat-speak"
            >
              {canSpeak ? <SpeakerHigh size={20} color={colors.tealDark} weight="fill" /> : <SpeakerSlash size={20} color={colors.inkFaint} weight="bold" />}
              {!plus.has('voice_replies') ? <Lock size={10} color={colors.amberDark} weight="bold" style={styles.speakLock} /> : null}
            </Tap>
          ) : null}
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
          {plan ? (
            <AiBubble at={openedAt}>
              This plan is <Text style={styles.bold}>{rupees(plan.budget.total_eaten_cost_inr)}</Text> for {plan.meals.length} meals
              {plan.budget.fits_budget ? `, with ${rupees(plan.budget.money_left_inr)} to spare.` : `, ${rupees(Math.abs(plan.budget.gap_inr))} over budget.`} Tell me what to change, or ask me to add to your pantry or shopping list.
            </AiBubble>
          ) : (
            <AiBubble at={openedAt}>
              Hi, I am Tiffin Buddy. Tell me your budget and diet and I will plan your week. I can also fill your pantry and shopping list, tick off what you bought and open any screen. Type it or tap the mic and just say it.
            </AiBubble>
          )}

          {historyLoading && turns.length === 0 ? <Text style={styles.historyNote}>Loading earlier messages…</Text> : null}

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
                <PlanUpdate turn={turn} />
                {turn.plus ? (
                  <Tap onPress={() => go({ name: 'plus', feature: turn.plus })} style={styles.plusCard} scaleTo={0.98} accessibilityLabel="See Tiffin Logic Plus" testID="chat-plus">
                    <Crown size={22} color={colors.amber} weight="fill" />
                    <Text style={styles.plusText}>{PLUS_NUDGE[turn.plus]}</Text>
                    <Text style={styles.plusCta}>See Plus</Text>
                  </Tap>
                ) : null}
              </View>
            ),
          )}


          {busy ? <TypingBubble /> : null}

          {error ? <ErrorNote error={error.e} context="chat" onRetry={() => void send(error.text, error.fridge)} /> : null}

          {/* Suggestions */}
          <Text style={styles.tryLabel}>{turns.length > 0 ? 'Try something else?' : 'Try one of these'}</Text>
          <View style={styles.chips}>
            {suggestions.map(({ label, message: m, fridge, Icon }) => (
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
                {fridge && !plus.has('fridge_replan') ? <Lock size={12} color={colors.amberDark} weight="bold" /> : null}
              </Tap>
            ))}
          </View>
          {usage ? (
            <Text style={[styles.usage, limitReached && { color: colors.redDark }]}>
              {limitReached ? 'No requests left today. They reset tomorrow.' : `${usage.used_today} of ${usage.limit} requests used today${plus.isPlus ? ' · Plus' : ''}`}
            </Text>
          ) : null}
          {limitReached && !plus.isPlus ? <TextLink title="Get more with Plus" onPress={() => go({ name: 'plus', feature: 'ai_more' })} /> : null}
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
                value={voice.listening && voice.partial ? voice.partial : message}
                onChangeText={(t) => {
                  setMessage(t);
                  if (inputError) setInputError(undefined);
                }}
                accessibilityLabel="Message"
                placeholder={voice.listening ? 'Listening… speak now' : user ? 'Ask or tell me anything…' : 'Sign in to chat'}
                placeholderTextColor={colors.inkFaint}
                editable={!!user}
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
                  testID="chat-mic"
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

/** Three dots in an assistant bubble while the reply is on its way. */
function TypingBubble() {
  const reduced = useReducedMotion();
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(reduced ? 1 : 0.3))).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.stagger(
        160,
        dots.map((d) =>
          Animated.sequence([
            Animated.timing(d, { toValue: 1, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
            Animated.timing(d, { toValue: 0.3, duration: 280, easing: Easing.in(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
          ]),
        ),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [dots, reduced]);
  return (
    <View style={styles.aiRow} accessibilityLabel="Tiffin Buddy is typing" accessibilityLiveRegion="polite" testID="chat-typing">
      <BotAvatar />
      <View style={[styles.aiBubble, styles.typing]}>
        {dots.map((d, i) => (
          <Animated.View key={i} style={[styles.dot, { opacity: d, transform: [{ translateY: d.interpolate({ inputRange: [0.3, 1], outputRange: [0, -3] }) }] }]} />
        ))}
      </View>
    </View>
  );
}

/**
 * What a reply did to the plan: cost before and after, the changes made and
 * anything that could not be done. A neutral card, so it reads as a result
 * rather than as something you or the assistant said.
 */
function PlanUpdate({ turn }: { turn: Turn }) {
  const cost = typeof turn.costAfter === 'number' && typeof turn.costBefore === 'number' && turn.costBefore !== turn.costAfter ? { before: turn.costBefore, after: turn.costAfter } : null;
  const applied = turn.applied?.slice(0, 3) ?? [];
  const rejected = turn.rejected?.[0];
  if (!cost && applied.length === 0 && !rejected) return null;
  const saved = cost ? cost.before - cost.after : 0;
  return (
    <View style={styles.update} testID="chat-plan-update">
      <View style={styles.updateHead}>
        <Coins size={18} color={colors.amber} weight="fill" />
        <Text style={styles.updateTitle}>Plan update</Text>
      </View>
      {cost ? (
        <View accessibilityLabel={`Plan cost ${rupees(cost.before)} to ${rupees(cost.after)}`}>
          <View style={styles.impactRow}>
            <Text style={styles.impactLabel}>This plan</Text>
            <Text style={styles.impactOld}>{rupees(cost.before)}</Text>
            <ArrowRight size={16} color={colors.ink} weight="bold" />
            <Text style={styles.impactNew}>{rupees(cost.after)}</Text>
          </View>
          <View style={styles.impactRule} />
          <View style={styles.impactRow}>
            <Text style={styles.impactLabel}>{saved > 0 ? 'You save' : 'It costs more by'}</Text>
            <View style={[styles.savePill, saved <= 0 && { backgroundColor: colors.redSoft }]}>
              <Text style={styles.saveText}>{rupees(Math.abs(saved))}</Text>
            </View>
          </View>
        </View>
      ) : null}
      {applied.length > 0 || rejected ? (
        <View style={[styles.updateList, cost ? styles.updateListSplit : null]}>
          {applied.map((line) => (
            <View key={line} style={styles.appliedRow}>
              <Check size={14} color={colors.tealDark} weight="bold" />
              <Text style={styles.appliedLine}>{line}</Text>
            </View>
          ))}
          {rejected ? (
            <View style={styles.appliedRow}>
              <X size={14} color={colors.redDark} weight="bold" />
              <Text style={styles.rejected}>Could not do: {rejected}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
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

  typing: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 14, paddingHorizontal: 16 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.amberDark },
  historyNote: { ...type.caption, textAlign: 'center' },

  update: { marginLeft: 42, backgroundColor: colors.paperDeep, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 12, gap: space.sm },
  updateHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  updateTitle: { fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 0.4, textTransform: 'uppercase', color: colors.inkSoft },
  updateList: { gap: 4 },
  updateListSplit: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.sm },
  impactRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  impactLabel: { fontFamily: font.bodySemi, fontSize: 14.5, color: colors.ink, flex: 1 },
  impactOld: { fontFamily: font.bodySemi, fontSize: 14, color: colors.inkSoft, textDecorationLine: 'line-through', textDecorationColor: colors.red },
  impactNew: { ...type.moneySm, fontSize: 18 },
  impactRule: { height: 1, backgroundColor: 'rgba(1,22,39,0.10)', marginVertical: 7 },
  savePill: { backgroundColor: colors.teal, borderRadius: radius.xs, paddingHorizontal: 10, paddingVertical: 3 },
  saveText: { ...type.moneySm },

  appliedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
  speak: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.line, marginTop: 6 },
  speakLock: { position: 'absolute', right: 4, bottom: 4 },
  plusCard: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: 42, backgroundColor: colors.amberMist, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 10, borderWidth: 1.5, borderColor: colors.amberSoft },
  plusText: { flex: 1, fontFamily: font.bodyMedium, fontSize: 13.5, color: colors.ink },
  plusCta: { fontFamily: font.bodyBold, fontSize: 13.5, color: colors.amberDark },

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
