import { useFonts } from 'expo-font';
import React, { useEffect } from 'react';
import { Platform, StatusBar, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider, BusyProvider, CelebrateProvider, FeedbackProvider, PlusProvider, ProfileProvider } from '../providers';
import { MascotGallery } from '../screens';
import { colors } from '../theme';
import { FONTS } from './fonts';
import { Gate } from './Gate';

// Keep the native splash up until fonts are in, so the JS splash never draws in fallback type.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Root component: fonts, the provider stack, then the signed-in/out gate. */
export default function App() {
  const [loaded, fontError] = useFonts(FONTS);
  const ready = loaded || !!fontError;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (loaded && Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hash === '#mascots') return <MascotGallery />;

  return (
    <SafeAreaProvider>
      {/* Pads for the status bar, notch/camera cutout and gesture bar on iOS and Android alike. */}
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <StatusBar barStyle="dark-content" />
      {!ready ? null : (
        <AuthProvider>
          <ProfileProvider>
          <PlusProvider>
          <FeedbackProvider>
            <CelebrateProvider>
              <BusyProvider>
                <Gate />
              </BusyProvider>
            </CelebrateProvider>
          </FeedbackProvider>
          </PlusProvider>
          </ProfileProvider>
        </AuthProvider>
      )}
    </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
});
