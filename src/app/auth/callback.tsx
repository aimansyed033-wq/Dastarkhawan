import { Redirect, useGlobalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth';
import { Colors, themed } from '@/constants/brand';
import { sessionFromUrl } from '@/lib/google-auth';

// Google sends people back here after they pick their account.
// Usually signInWithGoogle has already saved the login by the time this screen opens; then it
// just moves on. Otherwise it saves the login from the link itself. It never waits more than a
// few seconds (it used to spin forever when the phone gave it no link).
export default function AuthCallbackScreen() {
  const { user } = useAuth();
  const url = Linking.useLinkingURL();
  const params = useGlobalSearchParams<{ code?: string }>();
  const [done, setDone] = useState(false);

  useEffect(() => {
    const link = url?.includes('auth/callback') ? url : params.code ? `?code=${params.code}` : null;
    if (__DEV__) console.log('[google] callback screen, link:', link ? 'yes' : 'no');
    const timer = setTimeout(() => setDone(true), 4000);
    if (link) {
      sessionFromUrl(link)
        .catch(() => false)
        .finally(() => setDone(true));
    }
    return () => clearTimeout(timer);
  }, [url, params.code]);

  // The home screen sends a logged-in person to their own side of the app.
  if (user || done) return <Redirect href="/" />;
  return (
    <View style={styles.center}>
      <ActivityIndicator color={Colors.ink} />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bg },
  }),
);
