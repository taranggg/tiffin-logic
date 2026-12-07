import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api, type HouseholdView } from '../../api';
import { useApp, useAuth, useBusy, useFeedback, usePlus } from '../../providers';
import { Avatar, Banner, Body, Label, Small, ErrorNote, Field, PrimaryButton, Screen, SecondaryButton, SectionHead, Sheet, SkeletonRows, TextLink, TiffinCarrier, Title, TopBar, WavyRule } from '../../components';
import { Envelope, Users } from '../../constants';
import { lockedFeature, validateEmail } from '../../logic';
import { colors, font, radius, space, type } from '../../theme';

type Confirm = { kind: 'remove'; userId: string; who: string } | { kind: 'leave' } | null;

/**
 * Support screen: one plan, one shopping list, one family.
 * Invites are addressed to an email and activate on that person's next sign-in,
 * so you can add family who haven't made an account yet.
 */
export function HouseholdScreen() {
  const { user } = useAuth();
  const { back, go } = useApp();
  const { notify } = useFeedback();
  const plus = usePlus();
  const [view, setView] = useState<HouseholdView | null | undefined>(undefined);
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  useBusy(!!busy && busy.startsWith('revoke-'), 'Cancelling the invite…');
  const [error, setError] = useState<unknown>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setView(await api.myHousehold());
    } catch (e) {
      setError(e);
      setView(null);
    }
  }, []);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  const run = async (key: string, action: () => Promise<void>, success?: string) => {
    setBusy(key);
    setError(null);
    try {
      await action();
      if (success) notify(success, 'success');
    } catch (e) {
      // Starting or growing a household is Plus: go there instead of showing an error.
      if (lockedFeature(e)) go({ name: 'plus', feature: 'household' });
      else setError(e);
    } finally {
      setBusy(null);
    }
  };

  const emailError = validateEmail(email);

  const invite = () => {
    setEmailTouched(true);
    if (emailError) return;
    const to = email.trim().toLowerCase();
    if (view?.members.some((m) => m.email?.toLowerCase() === to)) {
      setError({ status: 400, message: `${to} is already in your household.` });
      return;
    }
    void run(
      'invite',
      async () => {
        setView(await api.inviteToHousehold(to));
        setEmail('');
        setEmailTouched(false);
      },
      `Invite sent to ${to}`,
    );
  };

  const nameOf = (member: { email?: string | null; user_id: string }) => (member.email ? member.email.split('@')[0] : `member ${member.user_id.slice(0, 4)}`);

  if (!user) {
    return (
      <Screen testID="screen-household">
        <TopBar onBack={back} />
        <TiffinCarrier width={96} style={{ alignSelf: 'center', marginBottom: space.lg }} />
        <Title sub="Sign in to share one weekly plan and one shopping list with your family.">Family plan</Title>
        <PrimaryButton title="Sign in to share" onPress={() => go({ name: 'signin', reason: 'household' })} />
      </Screen>
    );
  }

  return (
    <Screen testID="screen-household">
      <TopBar onBack={back} />
      <Title>{view ? 'My household' : 'Share one plan'}</Title>

      {error ? <ErrorNote error={error} context="household" onRetry={view === null ? load : undefined} /> : null}
      {view === undefined && !error ? <SkeletonRows rows={2} photo={36} label="Loading your household…" /> : null}

      {view === null && !error ? (
        <>
          <Body>One plan for the whole family: everyone sees the same week, and the shopping list is the same list. Anyone you add can swap a meal, and the engine re-costs it for everybody.</Body>
          <PrimaryButton
            title={plus.has('household') ? 'Create our household' : 'Create our household with Plus'}
            loadingTitle="Creating…"
            onPress={() =>
              plus.has('household')
                ? void run('create', async () => setView(await api.createHousehold()), 'Household created')
                : go({ name: 'plus', feature: 'household' })
            }
            loading={busy === 'create'}
            icon={<Users size={20} color={colors.white} weight="bold" />}
            style={{ marginTop: space.xl }}
          />
          <Small style={{ marginTop: space.md, color: colors.inkFaint }}>
            If someone already invited you, their household appears here the moment you sign in. Joining a household is free.
          </Small>
        </>
      ) : null}

      {view ? (
        <>
          <View style={styles.memberHead}>
            <Label>{view.members.length === 1 ? '1 person so far' : `${view.members.length} people`}</Label>
            <Text style={[styles.roleTag, { color: view.is_owner ? colors.tealDark : colors.inkFaint }]}>{view.is_owner ? 'You manage this' : 'Member'}</Text>
          </View>

          {view.members.map((member) => {
            const isYou = member.user_id === user.id;
            return (
              <View key={member.user_id} style={styles.memberRow}>
                <Avatar name={nameOf(member)} size={38} tone={isYou ? 'red' : 'amber'} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>{isYou ? 'You' : nameOf(member)}</Text>
                  <Small numberOfLines={1}>
                    {member.role === 'owner' ? 'Owner' : 'Member'}
                    {member.email ? ` · ${member.email}` : ''}
                  </Small>
                </View>
                {view.is_owner && !isYou ? (
                  <Pressable onPress={() => setConfirm({ kind: 'remove', userId: member.user_id, who: nameOf(member) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${nameOf(member)}`}>
                    <Text style={styles.removeText}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}

          {view.is_owner ? (
            <>
              <WavyRule style={{ marginTop: space.md }} />
              <SectionHead style={{ marginTop: space.md }}>Add family</SectionHead>
              <Small style={{ marginBottom: space.md }}>They do not need an account yet. The invite waits for them.</Small>
              <Field
                label="Their email"
                accessibilityLabel="Family member email"
                value={email}
                onChange={setEmail}
                onBlur={() => email && setEmailTouched(true)}
                placeholder="family@example.com"
                keyboardType="email-address"
                error={emailTouched ? emailError : undefined}
                leading={<Envelope size={20} color={colors.inkSoft} />}
                onSubmit={invite}
                returnKeyType="send"
                maxLength={120}
              />
              <PrimaryButton title="Send invite" loadingTitle="Sending…" onPress={invite} loading={busy === 'invite'} arrow={false} />

              {view.pending_invites.length > 0 ? (
                <View style={{ marginTop: space.xl }}>
                  <Label style={{ marginBottom: 6 }}>Waiting to join</Label>
                  {view.pending_invites.map((pending) => (
                    <View key={pending.id} style={styles.pendingRow}>
                      <Envelope size={18} color={colors.inkFaint} />
                      <Text style={styles.pendingEmail} numberOfLines={1}>
                        {pending.email}
                      </Text>
                      <Pressable
                        onPress={() =>
                          void run(
                            `revoke-${pending.id}`,
                            async () => {
                              await api.revokeInvite(pending.id);
                              await load();
                            },
                            'Invite cancelled',
                          )
                        }
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Cancel invite to ${pending.email}`}
                      >
                        <Text style={styles.removeText}>Cancel</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            <Small style={{ marginTop: space.lg }}>
              {view.members.length > 1 ? 'Ask the owner if someone else needs to join. Only they can send invites.' : 'Nobody else yet.'}
            </Small>
          )}

          <Banner tone="info" title="How sharing works" message="Everyone in the household sees shared plans in their history, with the same prices and the same shopping list." style={{ marginTop: space.xl }} />

          <TextLink title={view.is_owner ? 'Dissolve household' : 'Leave household'} color={colors.red} onPress={() => setConfirm({ kind: 'leave' })} style={{ marginTop: space.xl }} />
        </>
      ) : null}

      <Sheet visible={!!confirm} onClose={() => setConfirm(null)} title={confirm?.kind === 'remove' ? `Remove ${confirm.who}?` : view?.is_owner ? 'Dissolve household?' : 'Leave household?'}>
        <Body>
          {confirm?.kind === 'remove'
            ? 'They will stop seeing your shared plans. You can invite them again later.'
            : view?.is_owner
              ? 'Everyone will be removed and shared plans go back to their owners.'
              : 'You will stop seeing this family’s shared plans.'}
        </Body>
        <View style={{ gap: space.sm, marginTop: space.lg }}>
          <SecondaryButton
            title={confirm?.kind === 'remove' ? 'Yes, remove' : 'Yes, continue'}
            tone="red"
            loading={busy === 'confirm'}
            onPress={() => {
              const c = confirm;
              void run(
                'confirm',
                async () => {
                  if (c?.kind === 'remove') {
                    await api.removeMember(c.userId);
                    await load();
                  } else {
                    await api.leaveHousehold();
                    setView(null);
                  }
                  setConfirm(null);
                },
                c?.kind === 'remove' ? 'Removed from household' : 'Done',
              );
            }}
          />
          <TextLink title="Cancel" onPress={() => setConfirm(null)} />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  memberHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.sm },
  roleTag: { fontFamily: font.bodySemi, fontSize: 12 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  memberName: { fontFamily: font.bodySemi, fontSize: 15.5, color: colors.ink },
  removeText: { fontFamily: font.bodySemi, fontSize: 13.5, color: colors.red },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, borderRadius: radius.sm },
  pendingEmail: { flex: 1, ...type.small },
});
