import React, { useEffect, useRef } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../appState';
import { Empty, MascotSays, PrimaryButton, Screen, SecondaryButton, TopBar } from '../components';
import { useCelebrate } from '../celebrate';
import { useFeedback } from '../feedback';
import { rupees } from '../format';
import { useT } from '../i18n';
import { Barbell, CookingPot, Fire, Wallet } from '../icons';
import { cookingStreak, weekWrap } from '../logic/progress';
import { colors, font, radius, space, type } from '../theme';

/**
 * 07 · Week wrap-up — what the week added up to: meals cooked at home, money
 * kept, protein, the streak. Celebrates when every meal is done, and can be
 * shared as plain text.
 */
export function WrapScreen() {
  const { plan, cooked, cookLog, back, go } = useApp();
  const { t, display } = useT();
  const { notify } = useFeedback();
  const celebrate = useCelebrate();
  const wrap = plan ? weekWrap(plan, cooked) : null;
  const streak = cookingStreak(cookLog, new Date());

  const cheered = useRef(false);
  useEffect(() => {
    if (wrap?.done && !cheered.current) {
      cheered.current = true;
      celebrate();
    }
  }, [wrap?.done, celebrate]);

  if (!plan || !wrap) {
    return (
      <Screen testID="screen-wrap">
        <TopBar onBack={back} />
        <Empty title="No week to wrap up yet" action={<PrimaryButton title="Make my plan" onPress={() => go({ name: 'planner' })} />} />
      </Screen>
    );
  }

  const under = wrap.underBudget >= 0;
  const share = async () => {
    const text = t('wrap.shareText', {
      cooked: wrap.cooked,
      meals: wrap.meals,
      money: rupees(Math.abs(wrap.underBudget)),
      moneyWord: under ? t('wrap.under') : t('wrap.over'),
      protein: wrap.proteinPerPerson,
    });
    try {
      if (Platform.OS === 'web') {
        const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
        if (nav.share) await nav.share({ text });
        else {
          await nav.clipboard?.writeText(text);
          notify('Copied. Paste it anywhere', 'success');
        }
      } else await Share.share({ message: text });
    } catch {
      /* closing the share sheet is fine */
    }
  };

  return (
    <Screen
      testID="screen-wrap"
      footer={
        <View style={{ gap: space.sm }}>
          <PrimaryButton title={t('wrap.next')} onPress={() => go({ name: 'planner' })} testID="wrap-next" />
          <SecondaryButton title={t('wrap.share')} onPress={() => void share()} tone="ink" testID="wrap-share" />
        </View>
      }
    >
      <TopBar onBack={back} />
      <MascotSays
        mood={wrap.done ? 'cheer' : under ? 'saving' : 'think'}
        text={wrap.done ? t('wrap.title') : t('wrap.titleSoFar')}
        sub={wrap.done ? t('wrap.doneSay') : t('wrap.soFarSay')}
        titleFont={display}
        size={84}
      />

      <View style={styles.grid}>
        <Tile icon={<CookingPot size={22} color={colors.red} weight="duotone" />} value={`${wrap.cooked}/${wrap.meals}`} label={t('wrap.cooked')} testID="wrap-cooked" />
        <Tile
          icon={<Wallet size={22} color={under ? colors.tealDark : colors.red} weight="duotone" />}
          value={rupees(Math.abs(wrap.underBudget))}
          label={under ? t('wrap.under') : t('wrap.over')}
          tone={under ? 'teal' : 'red'}
        />
        <Tile icon={<Barbell size={22} color={colors.red} weight="duotone" />} value={`${wrap.proteinPerPerson} g`} label={t('wrap.protein')} />
        <Tile icon={<Fire size={22} color={colors.red} weight="fill" />} value={`${streak.days}`} label={t('wrap.streak')} />
      </View>

      <View style={styles.value}>
        <Text style={styles.valueBig}>{rupees(wrap.cookedValue)}</Text>
        <Text style={styles.valueText}>{t('wrap.value')}</Text>
      </View>

      <SecondaryButton title={t('wrap.back')} onPress={back} tone="ink" style={{ marginTop: space.lg }} />
    </Screen>
  );
}

function Tile({ icon, value, label, tone, testID }: { icon: React.ReactNode; value: string; label: string; tone?: 'teal' | 'red'; testID?: string }) {
  return (
    <View style={[styles.tile, tone === 'teal' && { backgroundColor: colors.tealMist }, tone === 'red' && { backgroundColor: colors.redMist }]} testID={testID}>
      {icon}
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.md },
  tile: { flexBasis: '47%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.lineSoft, padding: space.lg, gap: 4 },
  tileValue: { fontFamily: font.bodyBold, fontSize: 26, color: colors.ink, fontVariant: ['tabular-nums'], marginTop: space.xs },
  tileLabel: { ...type.caption, color: colors.inkSoft },
  value: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginTop: space.xl, backgroundColor: colors.amberMist, borderRadius: radius.md, padding: space.lg },
  valueBig: { fontFamily: font.bodyBold, fontSize: 22, color: colors.amberDark, fontVariant: ['tabular-nums'] },
  valueText: { fontFamily: font.bodyMedium, fontSize: 15, color: colors.ink, flex: 1 },
});
