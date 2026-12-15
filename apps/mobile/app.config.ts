import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Umgebungsabhängige Werte (keine Geheimnisse!):
 *  EXPO_PUBLIC_API_URL  – Backend (gleiches wie Web), z. B. https://dropindex.app
 *  EXPO_PUBLIC_WEB_URL  – Web-Adresse für Universal/App Links und das Brand-Dashboard
 *  EAS_PROJECT_ID       – für Expo Push-Token und EAS Build
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const webUrl = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://dropindex.app';
  const host = new URL(webUrl).host;
  const paths = ['/produkt', '/marken', '/release', '/suche'];
  return {
    ...(config as ExpoConfig),
    ios: { ...config.ios, associatedDomains: [`applinks:${host}`] },
    android: {
      ...config.android,
      intentFilters: [{
        action: 'VIEW', autoVerify: true, category: ['BROWSABLE', 'DEFAULT'],
        data: paths.map((pathPrefix) => ({ scheme: 'https', host, pathPrefix })),
      }],
    },
    extra: {
      ...config.extra,
      apiUrl: process.env.EXPO_PUBLIC_API_URL ?? webUrl,
      webUrl,
      ...(process.env.EAS_PROJECT_ID ? { eas: { projectId: process.env.EAS_PROJECT_ID } } : {}),
    },
  };
};
