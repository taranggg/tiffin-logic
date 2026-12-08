import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import type { NavStyle, TabName } from '../../../logic';
import { NotePencil } from '../../../constants';
import { colors, font, radius, space } from '../../../theme';
import { haptic } from '../../../services';
import { useT } from '../../../i18n';
import { Tap } from '../../primitives/Tap';
import { Wordmark } from '../../typography/Wordmark';
import { TiffinMark } from '../../illustrations/Art';
import { Mascot } from '../../illustrations/Mascot';
import { TAB_ITEMS } from '../TabBar';

/**
 * The tab bar's big-screen form. On a tablet it is a slim rail (icon over
 * label); on the web a sidebar with the wordmark. It speaks the same language
 * as the glass pill: the current tab sits in a white lens, its icon filled in
 * Punch Red, and the Shop badge counts what is left to buy.
 */
export function SideNav({
  variant,
  active,
  onTab,
  onNewPlan,
  badges,
}: {
  variant: Exclude<NavStyle, 'bar'>;
  active: TabName | null;
  onTab: (tab: TabName) => void;
  onNewPlan: () => void;
  badges?: Partial<Record<TabName, number>>;
}) {
  const { t } = useT();
  const rail = variant === 'rail';

  return (
    <View style={[styles.nav, rail ? styles.rail : styles.sidebar]} accessibilityRole="tablist">
      <View style={rail ? styles.brandRail : styles.brand}>
        {rail ? <TiffinMark size={38} /> : <Wordmark size={36} />}
      </View>

      <View style={rail ? styles.itemsRail : styles.items}>
        {TAB_ITEMS.map(({ tab, label, Icon }) => {
          const on = active === tab;
          const badge = badges?.[tab];
          return (
            <Tap
              key={tab}
              onPress={() => {
                haptic.select();
                onTab(tab);
              }}
              scaleTo={0.96}
              style={[rail ? styles.itemRail : styles.item, on && styles.itemOn]}
              accessibilityRole="tab"
              accessibilityLabel={badge ? `${t(`tab.${tab}`)}, ${badge} to do` : t(`tab.${tab}`)}
              accessibilityState={{ selected: on }}
              testID={`tab-${label.toLowerCase()}`}
            >
              <View>
                <Icon size={rail ? 24 : 22} color={on ? colors.red : colors.inkSoft} weight={on ? 'fill' : 'regular'} />
                {badge && rail ? <Badge n={badge} style={styles.badgeOnIcon} /> : null}
              </View>
              <Text style={[rail ? styles.labelRail : styles.label, on && styles.labelOn]} numberOfLines={1}>
                {t(`tab.${tab}`)}
              </Text>
              {badge && !rail ? <Badge n={badge} /> : null}
            </Tap>
          );
        })}
      </View>

      {/* Bottom: Tiffin Buddy nudges the next plan. */}
      {rail ? (
        <Tap
          onPress={onNewPlan}
          scaleTo={0.94}
          style={styles.newRail}
          accessibilityLabel="Plan a new week"
          testID="nav-new-plan"
        >
          <NotePencil size={22} color={colors.white} weight="bold" />
        </Tap>
      ) : (
        <View style={styles.buddy}>
          <Mascot mood="planning" size={64} still />
          <Text style={styles.buddyText}>Next week, sorted in a minute.</Text>
          <Tap
            onPress={onNewPlan}
            scaleTo={0.97}
            style={styles.newBtn}
            accessibilityLabel="Plan a new week"
            testID="nav-new-plan"
          >
            <NotePencil size={17} color={colors.white} weight="bold" />
            <Text style={styles.newText}>Plan a new week</Text>
          </Tap>
        </View>
      )}
    </View>
  );
}

function Badge({ n, style }: { n: number; style?: object }) {
  return (
    <View style={[styles.badge, style]}>
      <Text style={styles.badgeText}>{n > 99 ? '99+' : n}</Text>
    </View>
  );
}

const lens = {
  backgroundColor: colors.white,
  borderColor: colors.white,
  boxShadow: '0px 3px 10px rgba(1, 22, 39, 0.08), inset 0px -2px 6px rgba(231, 29, 54, 0.05)',
};

const styles = StyleSheet.create({
  nav: {
    height: '100%',
    backgroundColor: colors.paperWarm,
    borderRightWidth: 1,
    borderRightColor: colors.lineSoft,
    ...(Platform.OS === 'web' ? ({ userSelect: 'none' } as object) : null),
  },
  sidebar: { width: 232, paddingHorizontal: space.lg, paddingTop: space.xl, paddingBottom: space.lg },
  rail: { width: 88, alignItems: 'center', paddingTop: space.xl, paddingBottom: space.lg },

  brand: { paddingHorizontal: space.sm, marginBottom: space.xxl },
  brandRail: { marginBottom: space.xl },

  items: { gap: space.xs },
  itemsRail: { gap: space.sm, alignItems: 'center' },

  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  itemRail: {
    width: 68,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  itemOn: lens,

  label: { flex: 1, fontFamily: font.bodySemi, fontSize: 15.5, color: colors.inkSoft },
  labelRail: { fontFamily: font.bodySemi, fontSize: 11.5, color: colors.inkSoft },
  labelOn: { fontFamily: font.bodyBold, color: colors.ink },

  badge: {
    minWidth: 22,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeOnIcon: {
    position: 'absolute',
    top: -6,
    right: -14,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: colors.white,
  },
  badgeText: { fontFamily: font.bodyBold, fontSize: 11, lineHeight: 13, color: colors.white },

  buddy: {
    marginTop: 'auto',
    backgroundColor: colors.paper,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    padding: space.lg,
    alignItems: 'center',
    gap: space.sm,
  },
  buddyText: { fontFamily: font.bodySemi, fontSize: 14, lineHeight: 19, color: colors.ink, textAlign: 'center' },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'stretch',
    minHeight: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.red,
  },
  newText: { fontFamily: font.bodyBold, fontSize: 14, color: colors.white },

  newRail: {
    marginTop: 'auto',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
