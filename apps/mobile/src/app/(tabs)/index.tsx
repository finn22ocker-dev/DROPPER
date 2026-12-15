import { Image } from 'expo-image';
import { Link, router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Badge, Button, ErrorState, H1, H2, Loading, Muted, ProductGrid, ReleaseRow, s } from '@/components/ui';
import { API_URL } from '@/lib/config';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';
import { deviceTz, useLoad } from '@/lib/use-load';

export default function Home() {
  const { api } = useSession();
  const { width } = useWindowDimensions();
  const { data, error, loading, reload } = useLoad(() => api.home(), [api]);
  const tz = deviceTz();
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  const d = data!;
  const banner = d.placements.find((p) => p.format === 'home_banner');
  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScrollView contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={C.accent} />}>
        <H1>DROPINDEX</H1>
        <Pressable onPress={() => router.push('/suche')} style={[s.input, { justifyContent: 'center' }]} accessibilityRole="search" accessibilityLabel="Suche öffnen">
          <Text style={s.muted}>Marke, Piece oder Farbe …</Text>
        </Pressable>
        <Button title="📷  Mit Foto oder Screenshot suchen" onPress={() => router.push('/bild')} style={{ marginTop: 10 }} />

        {d.editorial && (
          <Link href={{ pathname: '/release/[slug]', params: { slug: d.editorial.slug } }} asChild>
            <Pressable style={{ marginTop: 24, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 18, backgroundColor: C.bg2 }}>
              <Badge tone="accent">Redaktionstipp</Badge>
              <Text style={[s.brand, { marginTop: 10 }]}>{d.editorial.brand.name}</Text>
              <Text style={{ color: C.text, fontSize: 26, fontWeight: '900' }}>{d.editorial.title}</Text>
            </Pressable>
          </Link>
        )}

        {banner && (
          <Pressable onPress={() => WebBrowser.openBrowserAsync(`${API_URL}/r/${banner.campaign_id}`)} accessibilityLabel={`Anzeige: ${banner.title}`}
            style={{ marginTop: 24, borderRadius: 18, overflow: 'hidden', backgroundColor: C.bg2 }}>
            {banner.image_url && <Image source={`${API_URL}${banner.image_url}`} style={{ width: '100%', aspectRatio: 3 }} contentFit="cover" />}
            <View style={{ padding: 14 }}><Badge tone="ad">{banner.label}</Badge><Text style={s.name}>{banner.title}</Text>{banner.body && <Muted>{banner.body}</Muted>}</View>
          </Pressable>
        )}

        <H2>Drops diese Woche</H2>
        {d.dropsThisWeek.length ? d.dropsThisWeek.map((r) => <ReleaseRow key={r.id} r={r} tz={tz} />) : <Muted>Diese Woche sind keine Drops bestätigt.</Muted>}

        <H2>Neu im Katalog</H2>
        <ProductGrid items={d.newInCatalog.slice(0, 6)} width={width} />

        <H2>Hot Deals</H2>
        <ProductGrid items={d.hotDeals.slice(0, 6)} width={width} />

        <H2>Marken</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {d.brands.map((b) => (
            <Link key={b.id} href={{ pathname: '/marken/[slug]', params: { slug: b.slug } }} asChild>
              <Pressable style={s.chip}><Text style={{ color: C.text, fontWeight: '700' }}>{b.name}</Text></Pressable>
            </Link>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
