import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { RefreshControl, ScrollView, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Empty, ErrorState, H1, H2, Loading, Muted, ProductGrid, ReleaseRow, s } from '@/components/ui';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';
import { deviceTz, useLoad } from '@/lib/use-load';

export default function Merkliste() {
  const { api, me, ready } = useSession();
  const { width } = useWindowDimensions();
  const { data, error, loading, reload } = useLoad(async () => {
    if (!me) return null;
    const [f, r] = await Promise.all([api.favorites(), api.reminders()]);
    return { favorites: f.items, reminders: r.releases };
  }, [api, me]);
  useFocusEffect(useCallback(() => { if (me) void reload(); }, [me, reload]));

  if (!ready) return <Loading />;
  if (!me) {
    return (
      <SafeAreaView style={s.screen} edges={['top']}>
        <Empty title="Deine Merkliste">
          <Muted style={{ textAlign: 'center', marginVertical: 12 }}>Melde dich an, um Pieces zu merken und an Drops erinnert zu werden.</Muted>
          <Button primary title="Anmelden" onPress={() => router.push('/login')} />
        </Empty>
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScrollView contentContainerStyle={s.pad} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={C.accent} />}>
        <H1>Merkliste</H1>
        {error && <ErrorState message={error} onRetry={reload} />}
        {loading && !data && <Loading />}
        {data && (
          <>
            <H2>Drop-Erinnerungen</H2>
            {data.reminders.length ? data.reminders.map((r) => <ReleaseRow key={r.id} r={r} tz={deviceTz()} />) : <Muted>Noch keine Erinnerungen.</Muted>}
            <H2>Gemerkte Pieces</H2>
            {data.favorites.length ? <ProductGrid items={data.favorites} width={width} /> : <Muted>Tippe auf ♡, um Pieces zu merken.</Muted>}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
