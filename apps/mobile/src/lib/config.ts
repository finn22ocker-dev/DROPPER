import Constants from 'expo-constants';

type Extra = { apiUrl?: string; webUrl?: string };
const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/** Basis-URL der API (gleiches Backend wie das Web). Wird über EXPO_PUBLIC_API_URL bzw. app.config.ts gesetzt. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? extra.apiUrl ?? 'http://localhost:3000').replace(/\/$/, '');
/** Öffentliche Web-Adresse (Marken-Dashboard, Kampagnenbuchung und Redaktion laufen im Web). */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL ?? extra.webUrl ?? API_URL).replace(/\/$/, '');
