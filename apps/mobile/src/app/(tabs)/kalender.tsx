import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Empty, ErrorState, H1, Loading, ReleaseRow, s } from '@/components/ui';
import { useSession } from '@/lib/session';
import { C } from '@/lib/theme';
import { deviceTz, useLoad } from '@/lib/use-load';

const RANGES = [['today', 'Heute'], ['week', 'Diese Woche'], ['all', 'Alle']] as const;

export default function Kalender() {
  const { api } = useSession();
  const [range, setRange] = useState<(typeof RANGES)[number][0]>('week');
  const { data, error, loading, reload } = useLoad(() => api.releases(range), [api, range]);
  const tz = deviceTz();
  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <FlatList
        contentContainerStyle={s.pad}
        data={data?.releases ?? []}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={C.accent} />}
        ListHeaderComponent={
          <View>
            <H1>Release-Kalender</H1>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }} accessibilityRole="tablist">
              {RANGES.map(([k, l]) => (
                <Pressable key={k} onPress={() => setRange(k)} accessibilityRole="tab" accessibilityState={{ selected: range === k }}
                  style={[s.chip, range === k && { backgroundColor: C.accent, borderColor: C.accent }]}>
                  <Text style={{ color: range === k ? C.accentText : C.text, fontWeight: '800' }}>{l}</Text>
                </Pressable>
              ))}
            </View>
            {loading && !data && <Loading />}
            {error && <ErrorState message={error} onRetry={reload} />}
          </View>
        }
        renderItem={({ item }) => <ReleaseRow r={item} tz={tz} />}
        ListEmptyComponent={!loading && !error ? <Empty title="Keine Drops in diesem Zeitraum." /> : undefined}
      />
    </SafeAreaView>
  );
}
