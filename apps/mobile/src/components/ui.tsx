import { formatPrice, formatReleaseWhen, type ProductCard as Card, type Release } from '@dropindex/shared';
import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useSession } from '@/lib/session';
import { C, space } from '@/lib/theme';

export function H1({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={s.h1}>{children}</Text>;
}
export function H2({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={s.h2}>{children}</Text>;
}
export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[s.muted, style]}>{children}</Text>;
}

export function Button({ title, onPress, primary, disabled, style, label }: { title: string; onPress: () => void; primary?: boolean; disabled?: boolean; style?: ViewStyle; label?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, primary && s.btnPrimary, disabled && { opacity: 0.5 }, pressed && { opacity: 0.8 }, style]}>
      <Text style={[s.btnText, primary && { color: C.accentText }]}>{title}</Text>
    </Pressable>
  );
}

export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'accent' | 'ok' | 'ad' }) {
  const bg = { muted: C.bg3, accent: C.accent, ok: '#1f3d2a', ad: '#2b2b33' }[tone];
  const fg = tone === 'accent' ? C.accentText : tone === 'ok' ? C.ok : C.text;
  return <View style={[s.badge, { backgroundColor: bg }]}><Text style={[s.badgeText, { color: fg }]}>{children}</Text></View>;
}

export function Loading() {
  return <View style={s.center} accessibilityLabel="Lädt"><ActivityIndicator color={C.accent} /></View>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={s.center} accessibilityRole="alert">
      <Text style={[s.h2, { textAlign: 'center' }]}>Das hat nicht geklappt</Text>
      <Muted style={{ textAlign: 'center', marginVertical: 8 }}>{message}</Muted>
      {onRetry && <Button title="Erneut versuchen" onPress={onRetry} />}
    </View>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <View style={[s.center, { paddingVertical: 32 }]}><Text style={s.h2}>{title}</Text>{children}</View>;
}

export function ProductTile({ p, width }: { p: Card; width: number }) {
  const { state, toggle } = useSession();
  const fav = state.favorites.has(p.id);
  const price = formatPrice(p.price_cents);
  return (
    <View style={{ width }}>
      <Link href={{ pathname: '/produkt/[slug]', params: { slug: p.slug } }} asChild>
        <Pressable accessibilityLabel={`${p.brand.name} ${p.name}${price ? `, ${price}` : ''}`}>
          <View style={[s.tileImg, { height: width * 1.25 }]}>
            {p.image ? <Image source={p.image} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />
              : <Text style={s.muted}>{p.brand.name}</Text>}
            <View style={s.badges}>
              {p.sponsored && <Badge tone="ad">{p.sponsored.label}</Badge>}
              {p.discount_pct ? <Badge tone="accent">{`−${p.discount_pct} %`}</Badge> : null}
              {p.availability === 'out_of_stock' && <Badge>Ausverkauft</Badge>}
            </View>
          </View>
          <Text style={s.brand}>{p.brand.name}</Text>
          <Text style={s.name} numberOfLines={2}>{p.name}</Text>
          <Text style={s.price}>
            {price ?? 'Preis unbekannt'}
            {p.compare_at_cents ? <Text style={s.strike}>{`  ${formatPrice(p.compare_at_cents)}`}</Text> : null}
          </Text>
        </Pressable>
      </Link>
      <Pressable onPress={() => toggle('favorites', p.id)} style={s.fav} hitSlop={8}
        accessibilityRole="button" accessibilityLabel={fav ? 'Von Merkliste entfernen' : 'Auf die Merkliste'} accessibilityState={{ selected: fav }}>
        <Text style={{ color: fav ? C.accent : C.text, fontSize: 18 }}>{fav ? '♥' : '♡'}</Text>
      </Pressable>
    </View>
  );
}

export function ProductGrid({ items, width }: { items: Card[]; width: number }) {
  const col = (width - space(4) * 2 - space(3)) / 2;
  return (
    <View style={s.grid}>
      {items.map((p) => <ProductTile key={p.id} p={p} width={col} />)}
    </View>
  );
}

const STATUS: Record<string, string> = { announced: 'Angekündigt', live: 'Live', sold_out: 'Ausverkauft', postponed: 'Verschoben', cancelled: 'Abgesagt' };

export function ReleaseRow({ r, tz }: { r: Release; tz: string }) {
  const { state, toggle } = useSession();
  const w = formatReleaseWhen(r, tz);
  const on = state.reminders.has(r.id);
  return (
    <View style={s.row}>
      <Link href={{ pathname: '/release/[slug]', params: { slug: r.slug } }} asChild>
        <Pressable style={{ flex: 1 }} accessibilityLabel={`${r.brand.name}: ${r.title}, ${w.date}${w.time ? `, ${w.time}` : ', Uhrzeit offen'}`}>
          <Text style={s.brand}>{r.brand.name}{r.sponsored ? '  · Anzeige' : ''}</Text>
          <Text style={s.name}>{r.title}</Text>
          <Text style={s.muted}>{w.date} · {w.time ?? 'Uhrzeit offen'} · {STATUS[r.status] ?? r.status}</Text>
        </Pressable>
      </Link>
      <Pressable onPress={() => toggle('reminders', r.id)} hitSlop={8} style={[s.chip, on && { borderColor: C.accent }]}
        accessibilityRole="button" accessibilityLabel={on ? `Erinnerung für ${r.title} entfernen` : `Erinnerung für ${r.title} setzen`}>
        <Text style={{ color: on ? C.accent : C.text, fontWeight: '700' }}>{on ? '✓ Erinnert' : 'Erinnern'}</Text>
      </Pressable>
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { padding: space(4), paddingBottom: space(24) },
  h1: { color: C.text, fontSize: 34, fontWeight: '900', letterSpacing: -0.5, marginBottom: space(2) },
  h2: { color: C.text, fontSize: 22, fontWeight: '800', marginTop: space(6), marginBottom: space(3) },
  muted: { color: C.muted, fontSize: 14 },
  btn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg2 },
  btnPrimary: { backgroundColor: C.accent, borderColor: C.accent },
  btnText: { color: C.text, fontWeight: '800', fontSize: 15 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginRight: 4, marginBottom: 4 },
  badgeText: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(6) },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3) },
  tileImg: { borderRadius: 14, backgroundColor: C.bg2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  badges: { position: 'absolute', left: 8, top: 8, flexDirection: 'row', flexWrap: 'wrap', right: 40 },
  fav: { position: 'absolute', right: 8, top: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(10,10,11,.7)', alignItems: 'center', justifyContent: 'center' },
  brand: { color: C.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 8 },
  name: { color: C.text, fontSize: 15, fontWeight: '600', marginTop: 2 },
  price: { color: C.text, fontSize: 15, fontWeight: '800', marginTop: 4 },
  strike: { color: C.muted, textDecorationLine: 'line-through', fontWeight: '400' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  chip: { paddingHorizontal: 14, minHeight: 40, borderRadius: 999, borderWidth: 1, borderColor: C.line, justifyContent: 'center' },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg2, color: C.text, paddingHorizontal: 14, fontSize: 16 },
});
