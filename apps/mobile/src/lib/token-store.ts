import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'dropindex.session';

/** Sitzungstoken: auf Geräten im Schlüsselbund/Keystore, im Web-Build im localStorage. */
export const tokenStore = {
  async get(): Promise<string | null> {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(KEY) ?? null;
    return SecureStore.getItemAsync(KEY);
  },
  async set(token: string | null): Promise<void> {
    if (Platform.OS === 'web') {
      if (token) globalThis.localStorage?.setItem(KEY, token); else globalThis.localStorage?.removeItem(KEY);
      return;
    }
    if (token) await SecureStore.setItemAsync(KEY, token); else await SecureStore.deleteItemAsync(KEY);
  },
};
