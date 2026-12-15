import type { SearchResponse, Suggestion } from '@dropindex/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Empty, ErrorState, H1, H2, Loading, Muted, ProductGrid, s } from '@/components/ui';
import { pickImage } from '@/lib/pick-image';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';

export default function Suche() {
  const { api } = useSession();
  const params = useLocalSearchParams<{ q?: string }>();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState(params.q ?? '');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [res, setRes] = useState<SearchResponse & { related?: SearchResponse['items']; relatedReason?: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => { api.suggest(q).then((r) => setSuggestions(r.suggestions)).catch(() => undefined); }, 180);
    return () => clearTimeout(t);
  }, [q, api]);

  async function run(query = q) {
    setSuggestions([]); setBusy(true); setError(null);
    try { setRes(await api.search({ q: query })); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  useEffect(() => {
    if (!params.q) return;
    let alive = true;
    api.search({ q: params.q }).then((r) => { if (alive) setRes(r); }, (e) => { if (alive) setError((e as Error).message); });
    return () => { alive = false; };
  }, [params.q, api]);

  const camera = async (source: 'camera' | 'library') => {
    const img = await pickImage(source);
    if (img.uri) router.push({ pathname: '/bild', params: { uri: img.uri, mime: img.mime ?? 'image/jpeg' } });
    else if (img.message) setError(img.message);
  };

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        <H1>Suche</H1>
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => run()} returnKeyType="search" placeholder="z. B. NOFS Tracksuit schwarz"
          placeholderTextColor={C.muted} style={s.input} accessibilityLabel="Suchbegriff" autoCorrect={false} />
        {q.trim().length >= 2 && suggestions.length > 0 && (
          <View style={{ backgroundColor: C.bg2, borderRadius: 14, marginTop: 6 }} accessibilityRole="list">
            {suggestions.map((sg) => (
              <Pressable key={`${sg.type}-${sg.slug}`} style={{ padding: 12 }} onPress={() => {
                setSuggestions([]);
                if (sg.type === 'brand') router.push({ pathname: '/marken/[slug]', params: { slug: sg.slug } });
                else if (sg.type === 'product') router.push({ pathname: '/produkt/[slug]', params: { slug: sg.slug } });
                else { setQ(sg.label); void run(sg.label); }
              }}>
                <Text style={{ color: C.text }}>{sg.label} <Text style={s.muted}>{sg.type === 'brand' ? 'Marke' : sg.type === 'product' ? 'Produkt' : 'Kategorie'}</Text></Text>
              </Pressable>
            ))}
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <Button title="📷 Kamera" onPress={() => camera('camera')} style={{ flex: 1 }} label="Foto aufnehmen und suchen" />
          <Button title="🖼 Galerie" onPress={() => camera('library')} style={{ flex: 1 }} label="Bild aus Galerie wählen und suchen" />
        </View>
        {busy && <Loading />}
        {error && <ErrorState message={error} />}
        {res && !busy && (
          <>
            <Muted style={{ marginTop: 16 }}>{res.total} Ergebnisse</Muted>
            {res.items.length ? <View style={{ marginTop: 12 }}><ProductGrid items={res.items} width={width} /></View>
              : <Empty title="Kein exakter Treffer." />}
            {res.related && res.related.length > 0 && (
              <>
                <H2>Ähnliche Pieces</H2>
                {res.relatedReason && <Muted style={{ marginBottom: 12 }}>{res.relatedReason}</Muted>}
                <ProductGrid items={res.related} width={width} />
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
