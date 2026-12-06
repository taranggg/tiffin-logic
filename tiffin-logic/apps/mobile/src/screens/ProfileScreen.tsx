import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api, type Plan } from '../api';
import { useApp } from '../appState';
import { useAuth } from '../auth';
import { clearGuestPlans, pendingGuestPlans } from '../guestPlans';
import {
  Above,
  Avatar,
  Banner,
  BowlPhoto,
  BrushShape,
  ErrorNote,
  IconButton,
  PrimaryButton,
  Screen,
  SecondaryButton,
  SectionHead,
  Sheet,
  Sparkle,
  Tap,
  TextLink,
  Toggle,
  TopBar,
  WavyRule,
} from '../components';
import { useBusy } from '../busy';
import { useFeedback } from '../feedback';
import { food } from '../food';
import { DIET_SHORT, GOAL_LABEL, SHORT_APPLIANCE, dateRange, displayName, rupees } from '../format';
import { ArrowsClockwise, Bell, CaretRight, CookingPot, Crown, Gear, Jar, Leaf, MapPin, SignIn, SignOut, Translate, Trash, Users } from '../icons';
import { colors, font, radius, space, type } from '../theme';

/** 08 · Profile & history — "Make next week easier." */
export function ProfileScreen() {
  const { user, signOut } = useAuth();
  const { plan: currentPlan, setPlan, setDraft, draft, pantry, settings, setSettings, go, tab, reset } = useApp();
  const { notify } = useFeedback();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [members, setMembers] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [claimed, setClaimed] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  useBusy(busyId !== null, 'Removing this plan…');
  const [confirm, setConfirm] = useState<Plan | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const requestSeq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++requestSeq.current;
    setError(null);
    try {
      const rows = await api.listPlans();
      if (mine === requestSeq.current) setPlans(rows);
    } catch (e) {
      if (mine === requestSeq.current) setError(e);
    }
  }, []);

  // One pass per visit: claim plans built as a guest, then read history.
  useEffect(() => {
    if (!user) {
      setPlans(null);
      setMembers(null);
      return;
    }
    let alive = true;
    (async () => {
      const pending = await pendingGuestPlans();
      if (pending.length > 0) {
        try {
          const result = await api.claimPlans(pending);
          await clearGuestPlans();
          if (alive && result.claimed.length > 0) setClaimed(result.claimed.length);
        } catch {
          /* retry next visit */
        }
      }
      if (alive) await load();
    })();
    api
      .myHousehold()
      .then((view) => alive && setMembers(view ? view.members.length : 0))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [user, load]);

  useBusy(!!user && plans === null && !error, 'Finding your past weeks…');

  const remove = async (target: Plan) => {
    setConfirm(null);
    setBusyId(target.id);
    try {
      await api.deletePlan(target.id);
      setPlans((current) => (current ?? []).filter((p) => p.id !== target.id));
      if (currentPlan?.id === target.id) setPlan(null);
      notify('Plan removed', 'info');
    } catch (e) {
      setError(e);
      notify('Could not remove that plan', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const repeat = (p: Plan) => {
    setDraft(p.input);
    go({ name: 'building' });
  };

  const open = (p: Plan) => {
    setPlan(p);
    tab('week');
    notify(`Opened ${dateRange(p.created_at, p.input.duration_days)}`, 'info');
  };

  const name = displayName(user?.email);
  const appliances = draft?.appliances ?? currentPlan?.input.appliances ?? [];
  const diet = draft?.diet ?? currentPlan?.input.diet ?? 'veg';
  const kitchen = appliances.length > 0 ? appliances.map((a) => SHORT_APPLIANCE[a] ?? a).join(', ') : 'Not set yet';
  const pantryCount = Object.keys(pantry).length;

  return (
    <Screen testID="screen-profile">
      <TopBar
        right={
          <View style={{ marginRight: -8 }}>
            <IconButton onPress={() => setSettingsOpen(true)} label="Settings" testID="settings">
              <Gear size={24} color={colors.ink} weight="bold" />
            </IconButton>
          </View>
        }
      />

      {/* Identity */}
      <View style={styles.identity}>
        <Avatar name={user ? name : 'Guest'} size={76} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1} accessibilityRole="header">
            {user ? name : 'Guest cook'}
          </Text>
          <View style={styles.tagRow}>
            <MapPin size={16} color={colors.red} weight="bold" />
            <Text style={styles.tag}>Ranchi</Text>
          </View>
          <View style={styles.tagRow}>
            <Leaf size={16} color={colors.leaf} weight="bold" />
            <Text style={styles.tag}>{DIET_SHORT[diet] ?? diet}</Text>
            <View style={styles.tagDivider} />
            <Translate size={16} color={colors.redDark} weight="bold" />
            <Text style={styles.tag}>English</Text>
          </View>
        </View>
      </View>

      <WavyRule style={{ marginVertical: space.md }} />

      {!user ? (
        <Tap onPress={() => go({ name: 'signin', reason: 'save' })} style={styles.signInCard} scaleTo={0.98} accessibilityLabel="Sign in to save your plans" testID="profile-signin">
          <SignIn size={22} color={colors.ink} weight="bold" />
          <View style={{ flex: 1 }}>
            <Text style={styles.signInTitle}>Save your plans</Text>
            <Text style={styles.signInBody}>Sign in and every week you plan is kept here, ready to repeat.</Text>
          </View>
          <CaretRight size={16} color={colors.ink} weight="bold" />
        </Tap>
      ) : null}

      <SettingRow
        icon={<Users size={22} color={colors.ink} />}
        label="My household"
        value={!user ? 'Sign in' : members === null ? '' : members === 0 ? 'Set up' : `${members} ${members === 1 ? 'member' : 'members'}`}
        loading={!!user && members === null}
        onPress={() => go({ name: 'household' })}
      />
      <SettingRow icon={<CookingPot size={22} color={colors.ink} />} label="My kitchen" value={kitchen} onPress={() => go({ name: 'planner', step: 'kitchen' })} />
      <SettingRow icon={<Jar size={22} color={colors.ink} />} label="My pantry" value={pantryCount === 0 ? 'Add items' : `${pantryCount} ${pantryCount === 1 ? 'item' : 'items'}`} onPress={() => tab('pantry')} />
      <View style={styles.setting}>
        <Bell size={22} color={colors.ink} />
        <Text style={[styles.settingLabel, { flex: 1 }]}>Reminders from Tiffin Buddy</Text>
        <Toggle
          value={settings.reminders}
          onChange={(v) => {
            setSettings({ ...settings, reminders: v });
            notify(v ? 'Tiffin Buddy will remind you at 8 am with the menu and at 8 pm about prep' : 'Reminders turned off', v ? 'success' : 'info');
          }}
          label="Cooking reminders from Tiffin Buddy"
          testID="reminders"
        />
      </View>

      {/* History */}
      <SectionHead style={{ marginTop: space.xl }}>My plans</SectionHead>

      {claimed > 0 ? <Banner tone="success" message={`${claimed} plan${claimed > 1 ? 's' : ''} from before you signed in ${claimed > 1 ? 'are' : 'is'} now saved here.`} style={{ marginBottom: space.md }} onClose={() => setClaimed(0)} /> : null}
      {error ? <ErrorNote error={error} context="history" onRetry={() => void load()} /> : null}


      {!user || plans?.length === 0 ? (
        <View style={styles.empty}>
          <BowlPhoto source={food.khichdi} size={60} />
          <Text style={styles.emptyText}>
            {user ? 'Your first plan will show up here as soon as you build it.' : 'Plans you build after signing in show up here, ready to repeat.'}
          </Text>
        </View>
      ) : null}

      {plans?.map((p, index) => {
        const last = index === plans.length - 1;
        const range = dateRange(p.created_at, p.input.duration_days);
        const isCurrent = currentPlan?.id === p.id;
        return (
          <View key={p.id} style={[styles.timelineRow, busyId === p.id && { opacity: 0.4 }]}>
            <View style={styles.rail}>
              <View style={[styles.railLine, index === 0 && { top: '50%' }, last && { bottom: '50%' }]} />
              <View style={[styles.node, isCurrent && styles.nodeCurrent]} />
            </View>
            <Tap onPress={() => open(p)} style={styles.planMain} scaleTo={0.98} accessibilityLabel={`Open plan ${range}`}>
              <Text style={styles.planRange}>
                {range}
                {isCurrent ? <Text style={styles.current}>  Open now</Text> : null}
              </Text>
              <Text style={styles.planMeta}>
                <Text style={styles.planCost}>{rupees(p.budget.total_eaten_cost_inr)}</Text>
                {' · '}
                {GOAL_LABEL[p.input.goal ?? 'balanced']} · {DIET_SHORT[p.input.diet] ?? p.input.diet}
              </Text>
            </Tap>
            <Tap onPress={() => repeat(p)} style={styles.repeat} scaleTo={0.9} accessibilityLabel={`Repeat plan ${range}`} disabled={busyId === p.id}>
              <Text style={styles.repeatText}>Repeat</Text>
              <ArrowsClockwise size={14} color={colors.ink} weight="bold" />
            </Tap>
            <IconButton onPress={() => setConfirm(p)} label={`Remove plan ${range}`} size={34} disabled={busyId === p.id}>
              <Trash size={17} color={colors.inkFaint} weight="bold" />
            </IconButton>
          </View>
        );
      })}

      {/* Plus */}
      <Tap onPress={() => notify("Tiffin Logic Plus is coming soon. We'll let you know!", 'info')} style={styles.plus} scaleTo={0.98} accessibilityLabel="Tiffin Logic Plus, coming soon">
        <BrushShape color={colors.amberSoft} variant={2} />
        <Sparkle size={22} style={{ position: 'absolute', right: 6, top: -12 }} />
        <Above>
          <Crown size={40} color={colors.amber} weight="fill" />
        </Above>
        <View style={{ flex: 1 }}>
          <Text style={styles.plusTitle}>Tiffin Logic Plus</Text>
          <Text style={styles.plusSub}>More AI features, unlimited plans, fridge scan, and more.</Text>
        </View>
        <Above>
          <CaretRight size={18} color={colors.ink} weight="bold" />
        </Above>
      </Tap>

      <PrimaryButton title="Plan a new week" onPress={() => go({ name: 'planner' })} style={{ marginTop: space.xl }} />

      {/* Delete confirmation */}
      <Sheet visible={!!confirm} onClose={() => setConfirm(null)} title="Remove this plan?">
        <Text style={styles.confirmBody}>
          {confirm ? `${dateRange(confirm.created_at, confirm.input.duration_days)} will be removed from your history. This cannot be undone.` : ''}
        </Text>
        <View style={{ gap: space.sm, marginTop: space.lg }}>
          <SecondaryButton title="Yes, remove it" tone="red" onPress={() => confirm && void remove(confirm)} icon={<Trash size={18} color={colors.redDark} weight="bold" />} testID="confirm-remove" />
          <TextLink title="Keep it" onPress={() => setConfirm(null)} />
        </View>
      </Sheet>

      {/* Settings */}
      <Sheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} title="Settings">
        <Text style={styles.settingsWho}>{user ? `Signed in as ${user.email}` : "You're using Tiffin Logic as a guest."}</Text>
        {user ? (
          <SecondaryButton
            title={signingOut ? 'Signing out…' : 'Sign out'}
            tone="red"
            loading={signingOut}
            icon={<SignOut size={18} color={colors.redDark} weight="bold" />}
            onPress={() => {
              setSigningOut(true);
              void signOut().then(() => {
                setSigningOut(false);
                setSettingsOpen(false);
                setPlan(null);
                reset({ name: 'welcome' });
                notify('Signed out. See you soon', 'info');
              });
            }}
          />
        ) : (
          <PrimaryButton
            title="Sign in or create an account"
            onPress={() => {
              setSettingsOpen(false);
              go({ name: 'signin', reason: 'save' });
            }}
          />
        )}
        <Text style={styles.settingsFine}>Prices come from the Ranchi mandi table. Every rupee and gram in the app is worked out by the planner engine.</Text>
      </Sheet>
    </Screen>
  );
}

function SettingRow({ icon, label, value, onPress, loading }: { icon: React.ReactNode; label: string; value: string; onPress: () => void; loading?: boolean }) {
  return (
    <Tap onPress={onPress} scaleTo={0.98} style={[styles.setting, styles.settingRule]} accessibilityLabel={`${label}: ${value}`}>
      {icon}
      <Text style={styles.settingLabel}>{label}</Text>
      <Text style={styles.settingValue} numberOfLines={1}>
        {loading ? '' : value}
      </Text>
      <CaretRight size={15} color={colors.ink} weight="bold" />
    </Tap>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  name: { ...type.h1 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  tag: { fontFamily: font.bodyMedium, fontSize: 14.5, color: colors.ink },
  tagDivider: { width: 1, height: 16, backgroundColor: colors.line, marginHorizontal: 6 },

  signInCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.amberMist, borderRadius: radius.md, padding: space.md, marginBottom: space.sm },
  signInTitle: { fontFamily: font.bodyBold, fontSize: 15, color: colors.ink },
  signInBody: { ...type.caption, color: colors.inkSoft },

  setting: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52 },
  settingRule: { borderBottomWidth: 1, borderBottomColor: colors.line },
  settingLabel: { fontFamily: font.bodySemi, fontSize: 15.5, color: colors.ink },
  settingValue: { flex: 1, textAlign: 'right', fontFamily: font.body, fontSize: 13.5, color: colors.inkSoft },

  empty: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  emptyText: { flex: 1, ...type.small },

  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 64 },
  rail: { width: 18, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  railLine: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: colors.ink },
  node: { width: 14, height: 14, borderRadius: 7, borderWidth: 2.4, borderColor: colors.ink, backgroundColor: colors.paper },
  nodeCurrent: { backgroundColor: colors.red, borderColor: colors.red },
  planMain: { flex: 1, paddingVertical: 10 },
  planRange: { fontFamily: font.bodyBold, fontSize: 15.5, color: colors.ink },
  current: { fontFamily: font.bodySemi, fontSize: 12, color: colors.red },
  planMeta: { ...type.caption, color: colors.inkSoft, marginTop: 1 },
  planCost: { fontFamily: font.bodyBold, color: colors.ink },
  repeat: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.tealSoft, borderRadius: radius.pill, paddingHorizontal: space.md, height: 32 },
  repeatText: { fontFamily: font.bodySemi, fontSize: 13, color: colors.ink },

  plus: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: 22, paddingVertical: 20, marginTop: space.xl },
  plusTitle: { fontFamily: font.displayBold, fontSize: 17, color: colors.ink },
  plusSub: { ...type.caption, color: colors.inkSoft, marginTop: 1 },

  confirmBody: { ...type.body },
  settingsWho: { ...type.body, marginBottom: space.md },
  settingsFine: { ...type.caption, marginTop: space.lg },
});
