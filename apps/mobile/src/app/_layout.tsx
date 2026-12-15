import * as Notifications from 'expo-notifications';
import { DarkTheme, Stack, ThemeProvider, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SessionProvider } from '@/lib/session';
import { C } from '@/lib/theme';

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, primary: C.accent, text: C.text, border: C.line } };

/** Tippt man auf eine Drop-Erinnerung, öffnet die App die passende Seite (data.url, z. B. /release/…). */
function useNotificationLinks() {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = last?.notification.request.content.data?.url;
    if (last && last.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER && typeof url === 'string' && url.startsWith('/')) {
      router.push(url as never);
      void Notifications.clearLastNotificationResponseAsync?.();
    }
  }, [last]);
}

export default function RootLayout() {
  useNotificationLinks();
  return (
    <ThemeProvider value={theme}>
      <SessionProvider>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerStyle: { backgroundColor: C.bg }, headerTintColor: C.text, contentStyle: { backgroundColor: C.bg }, headerBackTitle: 'Zurück' }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="produkt/[slug]" options={{ title: '' }} />
          <Stack.Screen name="marken/[slug]" options={{ title: '' }} />
          <Stack.Screen name="release/[slug]" options={{ title: '' }} />
          <Stack.Screen name="bild" options={{ title: 'Bildsuche' }} />
          <Stack.Screen name="login" options={{ title: 'Anmelden', presentation: 'modal' }} />
        </Stack>
      </SessionProvider>
    </ThemeProvider>
  );
}
