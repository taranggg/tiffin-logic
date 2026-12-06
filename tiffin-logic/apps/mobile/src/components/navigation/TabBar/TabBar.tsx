import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { TabName } from '../../../logic';
import { CalendarBlank, ChatCircleDots, Jar, ShoppingCart, User } from '../../../constants';
import { colors, font, shadow, space, CONTENT_MAX } from '../../../theme';
import { haptic } from '../../../services';
import { useT } from '../../../i18n';

const ITEMS: Array<{ tab: TabName; label: string; Icon: typeof CalendarBlank }> = [
  { tab: 'week', label: 'Week', Icon: CalendarBlank },
  { tab: 'grocery', label: 'Shop', Icon: ShoppingCart },
  { tab: 'chat', label: 'Chat', Icon: ChatCircleDots },
  { tab: 'pantry', label: 'Pantry', Icon: Jar },
  { tab: 'profile', label: 'Me', Icon: User },
];

export const TAB_BAR_HEIGHT = 64;

/**
 * The five places you live in once a plan exists. The active tab gets a red
 * icon and a small amber brush mark; badges show what still needs doing
 * (items left to buy).
 */
export function TabBar({ active, onTab, badges }: { active: TabName | null; onTab: (tab: TabName) => void; badges?: Partial<Record<TabName, number>> }) {
  const { t } = useT();
  return (
    <View style={styles.outer} accessibilityRole="tablist">
      <View style={styles.bar}>
        {ITEMS.map(({ tab, label, Icon }) => (
          <TabItem key={tab} id={label.toLowerCase()} label={t(`tab.${tab}`)} on={active === tab} badge={badges?.[tab]} onPress={() => onTab(tab)}>
            <Icon size={24} color={active === tab ? colors.red : colors.inkSoft} weight={active === tab ? 'fill' : 'regular'} />
          </TabItem>
        ))}
      </View>
    </View>
  );
}

function TabItem({ id, label, on, badge, onPress, children }: { id: string; label: string; on: boolean; badge?: number; onPress: () => void; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: on ? 1 : 0, useNativeDriver: Platform.OS !== 'web', speed: 20, bounciness: 8 }).start();
  }, [on, v]);
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={styles.item}
      accessibilityRole="tab"
      accessibilityLabel={badge ? `${label}, ${badge} to do` : label}
      accessibilityState={{ selected: on }}
      testID={`tab-${id}`}
      hitSlop={4}
    >
      <Animated.View style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) }] }}>
        {children}
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
          </View>
        ) : null}
      </Animated.View>
      <Text style={[styles.label, on && styles.labelOn]}>{label}</Text>
      <Animated.View style={[styles.mark, { opacity: v, transform: [{ scaleX: v }] }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.lineSoft, ...shadow.bar },
  bar: { flexDirection: 'row', width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', height: TAB_BAR_HEIGHT, paddingHorizontal: space.sm },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontFamily: font.bodySemi, fontSize: 12, color: colors.inkSoft },
  labelOn: { fontFamily: font.bodyBold, color: colors.ink },
  mark: { position: 'absolute', bottom: 6, width: 18, height: 3, borderRadius: 2, backgroundColor: colors.amber },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  badgeText: { fontFamily: font.bodyBold, fontSize: 10, lineHeight: 12, color: colors.white },
});
