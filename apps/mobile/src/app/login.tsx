import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput } from 'react-native';
import { Button, H1, Muted, s } from '@/components/ui';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';

export default function Login() {
  const { login } = useSession();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true); setError(null);
    try { await login(email.trim(), password, mode); router.back(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        <H1>{mode === 'login' ? 'Anmelden' : 'Konto erstellen'}</H1>
        <TextInput style={[s.input, { marginBottom: 12 }]} value={email} onChangeText={setEmail} placeholder="E-Mail" placeholderTextColor={C.muted}
          autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" accessibilityLabel="E-Mail" />
        <TextInput style={s.input} value={password} onChangeText={setPassword} placeholder="Passwort (mind. 8 Zeichen)" placeholderTextColor={C.muted}
          secureTextEntry autoComplete={mode === 'login' ? 'current-password' : 'new-password'} accessibilityLabel="Passwort" onSubmitEditing={submit} />
        {error && <Muted style={{ color: C.danger, marginTop: 10 }}>{error}</Muted>}
        <Button primary title={busy ? 'Bitte warten …' : mode === 'login' ? 'Anmelden' : 'Registrieren'} onPress={submit} disabled={busy || !email || password.length < 8} style={{ marginTop: 16 }} />
        <Button title={mode === 'login' ? 'Noch kein Konto? Registrieren' : 'Schon ein Konto? Anmelden'} onPress={() => setMode(mode === 'login' ? 'signup' : 'login')} style={{ marginTop: 10 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
