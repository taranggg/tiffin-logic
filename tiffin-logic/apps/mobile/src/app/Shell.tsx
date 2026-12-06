import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, BackHandler, Easing, Platform, StyleSheet, View } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { TAB_BAR_SPACE, TabBar, TabBarSpaceProvider } from '../components';
import { activeTab, canGoBack, current, grocerySections, showsTabBar } from '../logic';
import { useApp, useAuth, useToastOffset } from '../providers';
import { motion } from '../theme';
import { renderRoute } from './routes';

const NATIVE = Platform.OS !== 'web';

/** Draws the current route, animates the move, and shows the tab bar where it belongs. */
export function Shell() {
  const { journey, back, tab, plan, bought } = useApp();
  const setToastOffset = useToastOffset();
  const { user } = useAuth();
  const route = current(journey);
  // What the glass tab bar blurs (Android only blurs inside a BlurTargetView).
  const blurTarget = useRef<React.ComponentRef<typeof View>>(null);
  const withTabs = showsTabBar(route);

  // Slide forward or back. Tab switches and resets are instant, like a native
  // tab bar: animating them only made every tap feel slow. The incoming screen
  // starts mostly visible so there is never a blank frame.
  const v = useRef(new Animated.Value(1)).current;
  const animated = journey.direction !== 'fade';
  useEffect(() => {
    if (!animated) {
      v.setValue(1);
      return;
    }
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: motion.nav, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
  }, [journey.seq, animated, v]);
  const dx = journey.direction === 'forward' ? 36 : journey.direction === 'back' ? -36 : 0;

  // Android hardware back follows the journey instead of closing the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack(journey)) {
        back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [journey, back]);

  // Toasts float above whatever sits at the bottom: the tab bar, plus the
  // grocery footer (Share / Clear) on the Shop tab.
  const routeName = current(journey).name;
  useEffect(() => {
    // Shop has a Share/Clear footer and Chat has its message box: float above both.
    const footer = routeName === 'grocery' && plan ? 76 : routeName === 'chat' && plan ? (user ? 72 : 150) : 0;
    // The wrap-up has two stacked footer buttons.
    setToastOffset(withTabs ? TAB_BAR_SPACE + 6 + footer : routeName === 'wrap' ? 160 : 96);
  }, [withTabs, routeName, plan, user, setToastOffset]);

  const toBuy = useMemo(() => {
    if (!plan) return 0;
    const items = grocerySections(plan.grocery_list).flatMap((s) => s.items);
    return items.filter((i) => !bought[i.ingredient_id]).length;
  }, [plan, bought]);

  return (
    <View style={styles.flex}>
      {/* The tab bar floats over the screen; screens keep their content and footers clear of it. */}
      <TabBarSpaceProvider value={withTabs ? TAB_BAR_SPACE : 0}>
      <BlurTargetView ref={blurTarget} style={styles.flex}>
      <Animated.View
        key={journey.seq}
        style={[
          styles.flex,
          {
            opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
            transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] }) }],
          },
        ]}
      >
        {renderRoute(route)}
      </Animated.View>
      </BlurTargetView>
      </TabBarSpaceProvider>
      {withTabs ? <TabBar active={activeTab(route)} onTab={tab} badges={{ grocery: plan && toBuy > 0 ? toBuy : undefined }} blurTarget={blurTarget} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
