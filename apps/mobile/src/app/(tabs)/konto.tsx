import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, H1, H2, Loading, Muted, s } from '@/components/ui';
import { WEB_URL } from '@/lib/config';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';

export default function Konto() {
  const { me, ready, logout, pushStatus, enablePush } = useSession();
  if (!ready) return <Loading />;
  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScrollView contentContainerStyle={s.pad}>
        <H1>Konto</H1>
        {me ? (
          <>
            <Muted>{me.email}</Muted>
            <H2>Benachrichtigungen</H2>
            <Muted style={{ marginBottom: 10 }}>Erinnerungen kommen zum gewählten Vorlauf vor Drop-Start, bei offener Uhrzeit am Drop-Tag ab 9 Uhr. Ruhezeiten stellst du im Web unter Konto ein.</Muted>
            <Button title="Push-Benachrichtigungen aktivieren" onPress={enablePush} />
            {pushStatus && <Muted style={{ marginTop: 8 }}>{pushStatus}</Muted>}

            <H2>Für Marken</H2>
            <View style={{ borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 16, backgroundColor: C.bg2 }}>
              <Text style={s.name}>{me.brands.length ? `Du verwaltest ${me.brands.map((b) => b.name).join(', ')}.` : 'Du arbeitest für eine Marke?'}</Text>
              <Muted style={{ marginVertical: 8 }}>Kampagnen buchen, Zahlungen und Statistiken laufen im Brand-Dashboard im Web.</Muted>
              <Button primary title={me.brands.length ? 'Brand-Dashboard öffnen' : 'Markenprofil beanspruchen'}
                onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}${me.brands.length ? '/brand' : '/brand/claim'}`)} />
            </View>

            <Button title="Abmelden" onPress={logout} style={{ marginTop: 32 }} />
          </>
        ) : (
          <>
            <Muted style={{ marginBottom: 16 }}>Suche, Kalender und Marken funktionieren ohne Konto. Mit Konto merkst du dir Pieces, folgst Marken und bekommst Drop-Erinnerungen.</Muted>
            <Button primary title="Anmelden oder registrieren" onPress={() => router.push('/login')} />
          </>
        )}
        <H2>Rechtliches</H2>
        <Muted>Preise, Verfügbarkeit und Termine stammen aus den angegebenen Quellen und werden mit Stand angezeigt. Gekauft wird im verlinkten Shop.</Muted>
      </ScrollView>
    </SafeAreaView>
  );
}
