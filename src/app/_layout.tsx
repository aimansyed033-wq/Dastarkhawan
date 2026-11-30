import {
  Manrope_400Regular,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';
import { GrandHotel_400Regular } from '@expo-google-fonts/grand-hotel';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AuthProvider } from '@/auth/auth';
import { NotificationWatcher } from '@/components/notification-watcher';
import { Colors } from '@/constants/brand';
import { DonationsProvider } from '@/data/donations';
import { FeedProvider } from '@/data/feed';
import { RequestProvider } from '@/data/request';
import { SmsProvider } from '@/data/sms-sim';
import { LanguageProvider } from '@/i18n/language';
import { ThemeProvider, useTheme } from '@/theme/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    GrandHotel_400Regular,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <LanguageProvider>
      <AuthProvider>
        <RequestProvider>
          <DonationsProvider>
            <FeedProvider>
              <SmsProvider>
                <NotificationWatcher />
                <ThemeProvider>
                  <ThemedStack />
                </ThemeProvider>
              </SmsProvider>
            </FeedProvider>
          </DonationsProvider>
        </RequestProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}

// Status bar and page background follow light / dark mode.
function ThemedStack() {
  const { scheme } = useTheme();
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.bg } }} />
    </>
  );
}
