import { Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { Badge, Button, ErrorState, H1, H2, Loading, Muted, ProductGrid, ReleaseRow, s } from '@/components/ui';
import { useSession } from '@/lib/session';
import { deviceTz, useLoad } from '@/lib/use-load';

export default function Marke() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { api, state, toggle } = useSession();
  const { width } = useWindowDimensions();
  const { data, error, loading, reload } = useLoad(() => api.brand(slug), [api, slug]);
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorState message={error ?? 'Marke nicht gefunden'} onRetry={reload} />;
  const b = data.brand;
  const following = state.follows.has(b.id);
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Stack.Screen options={{ title: b.name }} />
      <H1>{b.name}</H1>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {b.verification_status === 'verified' ? <Badge tone="ok">Offizielle Quelle geprüft</Badge> : <Badge>Prüfung ausstehend</Badge>}
        {b.country && <Badge>{b.country}</Badge>}
      </View>
      {b.description && <Muted style={{ marginTop: 8 }}>{b.description}</Muted>}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <Button primary={!following} title={following ? '✓ Folgst du' : 'Folgen'} onPress={() => toggle('follows', b.id)}
          label={following ? `${b.name} nicht mehr folgen` : `${b.name} folgen`} />
        <Button title="Offizielle Seite ↗" onPress={() => WebBrowser.openBrowserAsync(b.official_url)} />
      </View>
      {b.verified_at && <Muted style={{ marginTop: 8, fontSize: 12 }}>Quelle geprüft am {b.verified_at}</Muted>}
      <H2>Kommende Releases</H2>
      {data.releases.length ? data.releases.map((r) => <ReleaseRow key={r.id} r={r} tz={deviceTz()} />) : <Muted>Keine bestätigten Releases.</Muted>}
      <H2>Produkte</H2>
      {data.products.length ? <ProductGrid items={data.products} width={width} /> : <Muted>Für diese Marke sind noch keine Produkte aus einer freigegebenen Quelle importiert.</Muted>}
    </ScrollView>
  );
}
