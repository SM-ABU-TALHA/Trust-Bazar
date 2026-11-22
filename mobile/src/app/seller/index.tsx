import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, EmptyState, Loading, Notice, Screen } from '@/components/ui';
import { apiData } from '@/lib/api';
import { formatTaka, relativeTime } from '@/lib/format';
import { colors, radius, spacing, text } from '@/lib/theme';
import type { SellerListing } from '@/lib/types';

export default function SellerDashboardScreen() {
  const router = useRouter();
  const [listings, setListings] = useState<SellerListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const items = await apiData<SellerListing[]>('/me/listings?limit=50');
      setListings(items ?? []);
    } catch {
      setError('Seller listings could not load. Seller role may be required.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const totalViews = listings.reduce((sum, listing) => sum + listing.views, 0);
  const active = listings.filter((listing) => listing.status === 'active').length;

  return (
    <Screen padded={false} scroll={false}>
      <View style={styles.header}>
        <View style={styles.stats}>
          <Stat label="Active" value={String(active)} />
          <Stat label="Listings" value={String(listings.length)} />
          <Stat label="Views" value={String(totalViews)} />
        </View>
        <Button label="Create listing" onPress={() => router.push('/seller/new')} />
      </View>

      {error ? (
        <View style={styles.error}>
          <Notice tone="danger">{error}</Notice>
        </View>
      ) : null}
      {loading ? <Loading label="Loading listings…" /> : null}

      <FlatList
        data={listings}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.rowBody}>
              <Text style={styles.title} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={text.caption}>
                {formatTaka(item.price)} · {item.views} views · {relativeTime(item.createdAt)}
              </Text>
              <View style={styles.badges}>
                <Badge label={item.status} tone={item.status === 'active' ? 'success' : 'neutral'} />
                {item.boost.active ? <Badge label="Boosted" tone="warning" /> : null}
              </View>
            </View>
            <View style={styles.rowActions}>
              <Button label="Edit" small variant="secondary" onPress={() => router.push(`/seller/${item.id}`)} />
              <Button label="Boost" small variant="ghost" onPress={() => router.push(`/boost/${item.id}`)} />
            </View>
          </View>
        )}
        ListEmptyComponent={
          loading ? undefined : (
            <EmptyState
              title="No listings yet"
              description="প্রথম লিস্টিং তৈরি করুন — ছবি, দাম ও জেলা দিয়ে শুরু করুন।"
              action={<Button label="Create listing" onPress={() => router.push('/seller/new')} />}
            />
          )
        }
      />
    </Screen>
  );
}

function Stat(props: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{props.value}</Text>
      <Text style={text.caption}>{props.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.surface,
    padding: spacing.lg,
    gap: spacing.md,
  },
  stats: { flexDirection: 'row', gap: spacing.md },
  stat: {
    flex: 1,
    backgroundColor: colors.ink50,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    gap: 2,
  },
  statValue: { fontSize: 20, fontWeight: '700', color: colors.ink900 },
  list: { padding: spacing.lg, gap: spacing.sm },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  rowBody: { flex: 1, gap: spacing.xs },
  rowActions: { gap: spacing.xs, alignItems: 'flex-end' },
  title: { fontSize: 15, fontWeight: '600', color: colors.ink900 },
  badges: { flexDirection: 'row', gap: spacing.xs },
  error: { paddingHorizontal: spacing.lg },
});
