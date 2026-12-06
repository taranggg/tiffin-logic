import { useFonts } from 'expo-font';
import React from 'react';
import { Platform, StatusBar, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AuthProvider, BusyProvider, CelebrateProvider, FeedbackProvider } from '../providers';
import { MascotGallery } from '../screens';
import { colors } from '../theme';
import { FONTS } from './fonts';
import { Gate, Splash } from './Gate';

/** Root component: fonts, the provider stack, then the signed-in/out gate. */
export default function App() {
  const [loaded] = useFonts(FONTS);

  if (loaded && Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hash === '#mascots') return <MascotGallery />;

  return (
    <SafeAreaProvider>
    {/* Pads for the status bar, notch/camera cutout and gesture bar on iOS and Android alike. */}
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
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
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
});
