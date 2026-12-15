import { formatPrice, formatRelative } from '@dropindex/shared';
import { Image } from 'expo-image';
import { Link, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Badge, Button, ErrorState, H1, H2, Loading, Muted, s } from '@/components/ui';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';

const AVAIL: Record<string, string> = { in_stock: 'Verfügbar', out_of_stock: 'Ausverkauft', preorder: 'Vorbestellung', unknown: 'Verfügbarkeit unbekannt' };

export default function Produkt() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { api, state, toggle } = useSession();
  const { width } = useWindowDimensions();
  const { data: p, error, loading, reload } = useLoad(() => api.product(slug), [api, slug]);
  if (loading && !p) return <Loading />;
  if (error || !p) return <ErrorState message={error ?? 'Produkt nicht gefunden'} onRetry={reload} />;
  const fav = state.favorites.has(p.id);
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ paddingBottom: 80 }}>
      <Stack.Screen options={{ title: p.brand.name }} />
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} accessibilityLabel="Produktbilder">
        {p.images.length ? p.images.map((img) => (
          <Image key={img.url} source={img.url} style={{ width, height: width * 1.25, backgroundColor: C.bg2 }} contentFit="cover" accessibilityLabel={img.alt ?? p.name} />
        )) : <View style={{ width, height: width, backgroundColor: C.bg2 }} />}
      </ScrollView>
      <View style={s.pad}>
        <Link href={{ pathname: '/marken/[slug]', params: { slug: p.brand.slug } }} asChild><Pressable><Text style={s.brand}>{p.brand.name}</Text></Pressable></Link>
        <H1>{p.name}</H1>
        <Muted>{[p.source_category, p.color].filter(Boolean).join(' · ')}</Muted>
        <Button title={fav ? '♥ Gemerkt' : '♡ Merken'} onPress={() => toggle('favorites', p.id)} style={{ marginTop: 12, alignSelf: 'flex-start' }}
          label={fav ? 'Von Merkliste entfernen' : 'Auf die Merkliste'} />

        <H2>Angebote</H2>
        {p.offers.length === 0 && <Muted>Aktuell kein Shop-Angebot bekannt.</Muted>}
        {p.offers.map((o) => (
          <View key={o.id} style={{ borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 16, marginBottom: 12, backgroundColor: C.bg2 }}>
            <Text style={s.name}>{o.shop.name}</Text>
            <Text style={[s.price, { fontSize: 22 }]}>
              {formatPrice(o.price_cents) ?? 'Preis unbekannt'}
              {o.compare_at_cents && o.discount_pct ? <Text style={s.strike}>{`  ${formatPrice(o.compare_at_cents)}`}</Text> : null}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
              {o.discount_pct ? <Badge tone="accent">{`−${o.discount_pct} %`}</Badge> : null}
              <Badge tone={o.availability === 'in_stock' ? 'ok' : 'muted'}>{AVAIL[o.availability] ?? o.availability}</Badge>
              {o.stale && <Badge>Daten veraltet</Badge>}
            </View>
            {o.sizes.length > 0 && (
              <Text style={[s.muted, { marginTop: 8 }]}>
                Größen: {o.sizes.map((z) => `${z.size}${z.available === false ? ' (ausverkauft)' : z.available === null ? ' (?)' : ''}`).join(', ')}
              </Text>
            )}
            <Muted style={{ marginTop: 6, fontSize: 12 }}>
              Stand {formatRelative(o.last_checked_at) ?? 'unbekannt'}{o.source_name ? ` · Quelle: ${o.source_name}` : ''}
              {o.discount_pct && o.compare_at_basis ? ` · Vergleichspreis: ${o.compare_at_basis}` : ''}
            </Muted>
            <Button primary title="Zum Shop ↗" onPress={() => WebBrowser.openBrowserAsync(o.url)} style={{ marginTop: 12 }} label={`Bei ${o.shop.name} öffnen`} />
          </View>
        ))}
        {p.description && (<><H2>Beschreibung</H2><Muted>{p.description}</Muted></>)}
      </View>
    </ScrollView>
  );
}
