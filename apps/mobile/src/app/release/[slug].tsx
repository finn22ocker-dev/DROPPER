import { formatCountdown, formatReleaseWhen } from '@dropindex/shared';
import { Image } from 'expo-image';
import { Link, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Badge, Button, ErrorState, H1, Loading, Muted, s } from '@/components/ui';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';
import { deviceTz, useLoad } from '@/lib/use-load';

const STATUS: Record<string, string> = { announced: 'Angekündigt', live: 'Live', sold_out: 'Ausverkauft', postponed: 'Verschoben', cancelled: 'Abgesagt' };

function Countdown({ at }: { at: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const c = formatCountdown(at, 'de', now);
  return c ? <Text style={{ color: C.accent, fontSize: 30, fontWeight: '900', fontVariant: ['tabular-nums'] }} accessibilityRole="timer" accessibilityLabel={`Noch ${c}`}>{c}</Text> : null;
}

export default function ReleaseScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { api, state, toggle } = useSession();
  const { data: r, error, loading, reload } = useLoad(() => api.release(slug), [api, slug]);
  if (loading && !r) return <Loading />;
  if (error || !r) return <ErrorState message={error ?? 'Release nicht gefunden'} onRetry={reload} />;
  const w = formatReleaseWhen(r, deviceTz());
  const on = state.reminders.has(r.id);
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Stack.Screen options={{ title: r.brand.name }} />
      {r.image_url && <Image source={r.image_url} style={{ width: '100%', aspectRatio: 1, borderRadius: 18, marginBottom: 16 }} contentFit="cover" />}
      <Link href={{ pathname: '/marken/[slug]', params: { slug: r.brand.slug } }} asChild><Pressable><Text style={s.brand}>{r.brand.name}</Text></Pressable></Link>
      <H1>{r.title}</H1>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Badge tone={r.status === 'live' ? 'accent' : 'muted'}>{STATUS[r.status] ?? r.status}</Badge></View>
      <Text style={[s.name, { marginTop: 12, fontSize: 18 }]}>{w.date} · {w.time ?? 'Uhrzeit offen'}</Text>
      {r.time_confirmed && r.release_at && r.status === 'announced' && <Countdown at={r.release_at} />}
      <Button primary={!on} title={on ? '✓ Erinnerung gesetzt' : 'Erinnern'} onPress={() => toggle('reminders', r.id)} style={{ marginTop: 16 }}
        label={on ? `Erinnerung für ${r.title} entfernen` : `Erinnerung für ${r.title} setzen`} />
      {r.description && <Muted style={{ marginTop: 16 }}>{r.description}</Muted>}
      <Button title="Quelle ansehen ↗" onPress={() => WebBrowser.openBrowserAsync(r.source_url)} style={{ marginTop: 16 }} />
    </ScrollView>
  );
}
