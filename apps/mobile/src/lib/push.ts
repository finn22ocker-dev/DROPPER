import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/**
 * Fragt die Push-Berechtigung an und liefert den Expo-Push-Token.
 * Benötigt ein physisches Gerät und eine EAS-Projekt-ID (extra.eas.projectId), sonst gibt es eine klare Meldung.
 */
export async function registerForPush(): Promise<{ token: string | null; platform: 'ios' | 'android' | 'web'; message: string }> {
  const platform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
  if (platform === 'web') return { token: null, platform, message: 'Push-Benachrichtigungen gibt es in der App.' };
  if (!Device.isDevice) return { token: null, platform, message: 'Push funktioniert nur auf einem echten Gerät.' };
  if (Platform.OS === 'android') {
    // eslint-disable-next-line import/namespace
    await Notifications.setNotificationChannelAsync('drops', { name: 'Drop-Erinnerungen', importance: Notifications.AndroidImportance.HIGH });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return { token: null, platform, message: 'Benachrichtigungen sind in den Systemeinstellungen deaktiviert.' };
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return { token: null, platform, message: 'EAS-Projekt-ID fehlt (siehe README, „App: Push einrichten“).' };
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return { token: data, platform, message: 'Push-Benachrichtigungen sind aktiv.' };
  } catch (e) {
    return { token: null, platform, message: `Push-Token nicht verfügbar: ${(e as Error).message}` };
  }
}
