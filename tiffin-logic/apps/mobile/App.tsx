import { useFonts } from 'expo-font';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Platform, SafeAreaView, StatusBar, StyleSheet, View } from 'react-native';
import { AppProvider, useApp } from './src/appState';
import { AuthProvider, useAuth } from './src/auth';
import { TAB_BAR_HEIGHT, TabBar } from './src/components/TabBar';
import { BusyProvider, FullLoader } from './src/busy';
import { CelebrateProvider } from './src/celebrate';
import { FeedbackProvider, useToastOffset } from './src/feedback';
import { activeTab, canGoBack, current, showsTabBar, type Route } from './src/logic/journey';
import { grocerySections } from './src/logic/plan';
import { AiScreen } from './src/screens/AiScreen';
import { BuildingScreen } from './src/screens/BuildingScreen';
import { CookScreen } from './src/screens/CookScreen';
import { GroceryScreen } from './src/screens/GroceryScreen';
import { IntroScreen } from './src/screens/IntroScreen';
import { MascotGallery } from './src/screens/MascotGallery';
import { HouseholdScreen } from './src/screens/HouseholdScreen';
import { PantryScreen } from './src/screens/PantryScreen';
import { PlanScreen } from './src/screens/PlanScreen';
import { PlannerScreen } from './src/screens/PlannerScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { RecipeScreen } from './src/screens/RecipeScreen';
import { SignInScreen } from './src/screens/SignInScreen';
import { SwapScreen } from './src/screens/SwapScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { WrapScreen } from './src/screens/WrapScreen';
import { keys, readJson } from './src/store';
import { colors, motion } from './src/theme';

const NATIVE = Platform.OS !== 'web';

/**
 * The journey, in one place:
 *
 *   Welcome → Planner (5 steps) → Building → Week ⇄ Shop ⇄ Chat ⇄ Pantry ⇄ Me
 *                                             ↳ Recipe → Cook mode → back to Week
 *                                             ↳ Swap
 *
 * Navigation is a reducer (src/logic/journey.ts); this shell only draws the
 * current route, animates the move, and shows the tab bar where it belongs.
 */
function renderRoute(route: Route) {
  switch (route.name) {
    case 'intro':
      return <IntroScreen />;
    case 'welcome':
      return <WelcomeScreen />;
    case 'planner':
      return <PlannerScreen initialStep={route.step} />;
    case 'building':
      return <BuildingScreen />;
    case 'week':
      return <PlanScreen />;
    case 'grocery':
      return <GroceryScreen />;
    case 'chat':
      return <AiScreen />;
    case 'pantry':
      return <PantryScreen />;
    case 'profile':
      return <ProfileScreen />;
    case 'recipe':
      return <RecipeScreen recipeId={route.recipeId} servings={route.servings} day={route.day} slot={route.slot} />;
    case 'cook':
      return <CookScreen recipeId={route.recipeId} servings={route.servings} day={route.day} slot={route.slot} />;
    case 'swap':
      return <SwapScreen day={route.day} slot={route.slot} />;
    case 'signin':
      return <SignInScreen reason={route.reason} />;
    case 'household':
      return <HouseholdScreen />;
    case 'wrap':
      return <WrapScreen />;
    default:
      return <WelcomeScreen />;
  }
}

function Shell() {
  const { journey, back, tab, plan, bought } = useApp();
  const setToastOffset = useToastOffset();
  const route = current(journey);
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
    const footer = routeName === 'grocery' && plan ? 76 : routeName === 'chat' && plan ? 72 : 0;
    // The wrap-up has two stacked footer buttons.
    setToastOffset(withTabs ? TAB_BAR_HEIGHT + 16 + footer : routeName === 'wrap' ? 160 : 96);
  }, [withTabs, routeName, plan, setToastOffset]);

  const toBuy = useMemo(() => {
    if (!plan) return 0;
    const items = grocerySections(plan.grocery_list).flatMap((s) => s.items);
    return items.filter((i) => !bought[i.ingredient_id]).length;
  }, [plan, bought]);

  return (
    <View style={styles.flex}>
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
      {withTabs ? <TabBar active={activeTab(route)} onTab={tab} badges={{ grocery: plan && toBuy > 0 ? toBuy : undefined }} /> : null}
    </View>
  );
}

function Splash() {
  return (
    <FullLoader label="Setting the table…" />
  );
}

function Gate() {
  const { restoring } = useAuth();
  // First launch opens on Tiffin Buddy's intro; after that, straight to Welcome.
  const [seenIntro, setSeenIntro] = useState<boolean | null>(null);
  useEffect(() => {
    void readJson<boolean>(keys.seenIntro, false).then(setSeenIntro);
  }, []);
  if (restoring || seenIntro === null) return <Splash />;
  return (
    <AppProvider startAt={seenIntro ? undefined : { name: 'intro' }}>
      <Shell />
    </AppProvider>
  );
}

export default function App() {
  const [loaded] = useFonts({
    'Fraunces-SemiBold': require('./assets/fonts/Fraunces-SemiBold.ttf'),
    'Fraunces-Bold': require('./assets/fonts/Fraunces-Bold.ttf'),
    'Mukta-Regular': require('./assets/fonts/Mukta-Regular.ttf'),
    'Mukta-Medium': require('./assets/fonts/Mukta-Medium.ttf'),
    'Mukta-SemiBold': require('./assets/fonts/Mukta-SemiBold.ttf'),
    'Mukta-Bold': require('./assets/fonts/Mukta-Bold.ttf'),
    'IBMPlexMono-Medium': require('./assets/fonts/IBMPlexMono-Medium.ttf'),
    'IBMPlexMono-SemiBold': require('./assets/fonts/IBMPlexMono-SemiBold.ttf'),
  });

  if (loaded && Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hash === '#mascots') return <MascotGallery />;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      {!loaded ? (
        <Splash />
      ) : (
        <AuthProvider>
          <FeedbackProvider>
            <CelebrateProvider>
              <BusyProvider>
                <Gate />
              </BusyProvider>
            </CelebrateProvider>
          </FeedbackProvider>
        </AuthProvider>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: colors.paper },
});
