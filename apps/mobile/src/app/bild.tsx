import type { ImageSearchResponse } from '@dropindex/shared';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, View, useWindowDimensions } from 'react-native';
import { Button, Empty, ErrorState, H2, Loading, Muted, ProductGrid, s } from '@/components/ui';
import { pickImage } from '@/lib/pick-image';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';
import { errorMessage } from '@/lib/use-load';

/** Bildsuche: Bild (bereits im Systemeditor zugeschnitten) an denselben Server-Endpunkt wie im Web senden. */
export default function Bildsuche() {
  const params = useLocalSearchParams<{ uri?: string; mime?: string }>();
  const { api } = useSession();
  const { width } = useWindowDimensions();
  const [uri, setUri] = useState(params.uri ?? null);
  const [mime, setMime] = useState(params.mime ?? 'image/jpeg');
  const [result, setResult] = useState<{ key: string; res: ImageSearchResponse | null; error: string | null } | null>(null);
  const [nonce, setNonce] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [status, setStatus] = useState<{ available: boolean; reason?: string } | null>(null);

  useEffect(() => { api.imageSearchStatus().then(setStatus).catch(() => setStatus({ available: false, reason: 'Status nicht abrufbar.' })); }, [api]);

  const key = uri ? `${uri}#${nonce}` : null;
  useEffect(() => {
    if (!uri || !key) return;
    let alive = true;
    (async () => {
      const form = new FormData();
      if (Platform.OS === 'web') form.append('image', await (await fetch(uri)).blob(), 'bild.jpg');
      else form.append('image', { uri, name: 'bild.jpg', type: mime } as unknown as Blob);
      return api.imageSearch(form);
    })().then(
      (res) => { if (alive) setResult({ key, res, error: null }); },
      (e) => {
        if (!alive) return;
        const st = (e as { status?: number }).status;
        setResult({ key, res: null, error: st === 503 ? 'Die Bildsuche ist gerade nicht verfügbar. Bitte nutze die Textsuche.' : errorMessage(e) });
      },
    );
    return () => { alive = false; };
  }, [api, uri, mime, key]);

  const current = result && result.key === key ? result : null;
  const busy = !!key && !current;
  const res = current?.res ?? null;
  const error = current?.error ?? note;

  const pick = async (source: 'camera' | 'library') => {
    const r = await pickImage(source);
    setNote(r.message ?? null);
    if (r.uri) { setMime(r.mime ?? 'image/jpeg'); setUri(r.uri); }
  };

  const likely = res?.hits.filter((h) => h.tier === 'likely') ?? [];
  const similar = res?.hits.filter((h) => h.tier === 'similar') ?? [];

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      {status && !status.available && (
        <View style={{ borderLeftWidth: 4, borderLeftColor: C.danger, backgroundColor: C.bg2, padding: 12, borderRadius: 8, marginBottom: 12 }} accessibilityRole="alert">
          <Muted>Bildsuche gerade nicht verfügbar. {status.reason}</Muted>
        </View>
      )}
      {uri ? <Image source={uri} style={{ width: '100%', height: 260, borderRadius: 16, backgroundColor: C.bg2 }} contentFit="contain" accessibilityLabel="Dein Bild" />
        : <Muted>Fotografiere ein Piece oder wähle einen Screenshot. Beim Auswählen kannst du das Bild zuschneiden. Dein Bild wird nur zur Suche verarbeitet und nicht gespeichert.</Muted>}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <Button title="📷 Kamera" onPress={() => pick('camera')} style={{ flex: 1 }} />
        <Button title={uri ? 'Anderes Bild / neu zuschneiden' : '🖼 Galerie'} onPress={() => pick('library')} style={{ flex: 1 }} />
      </View>
      {busy && <Loading />}
      {error && <ErrorState message={error} onRetry={uri ? () => setNonce((n) => n + 1) : undefined} />}
      {res && res.status === 'ok' && (
        <>
          {likely.length > 0 && (<><H2>Wahrscheinlicher Treffer</H2><ProductGrid items={likely} width={width} /></>)}
          {similar.length > 0 && (<><H2>Ähnliche Pieces</H2><ProductGrid items={similar} width={width} /></>)}
          {res.tier === 'none' && (
            <Empty title="Kein verlässlicher Treffer">
              <Muted style={{ textAlign: 'center', marginVertical: 10 }}>Schneide enger auf das Piece zu oder suche per Text.</Muted>
              <Button title="Zur Textsuche" onPress={() => router.push('/suche')} />
            </Empty>
          )}
        </>
      )}
    </ScrollView>
  );
}
