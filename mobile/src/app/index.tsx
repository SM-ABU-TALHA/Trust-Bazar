import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ListingCard } from '@/components/listing-card';
import { Badge, Button, Card, Notice, Screen, SectionTitle } from '@/components/ui';
import { apiData } from '@/lib/api';
import { TOP_CATEGORIES, categoryLabel } from '@/lib/categories';
import { colors, radius, spacing, text } from '@/lib/theme';
import type { ListingCard as ListingCardModel } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

export default function HomeScreen() {
  const router = useRouter();
  const { status, user, config, needsOnboarding } = useAuth();
  const [trending, setTrending] = useState<ListingCardModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const items = await apiData<ListingCardModel[]>('/listings/trending?limit=12', { auth: false });
      setTrending(items ?? []);
    } catch {
      setError('Feed could not load. Tap retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (status !== 'loading' && needsOnboarding) router.replace('/onboarding');
  }, [status, needsOnboarding, router]);

  const enforcement = user?.enforcement;

  return (
    <Screen
      scroll
      padded={false}
      edges={['top']}
    >
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.heroTitle}>Trust Bazar</Text>
            <Text style={text.caption}>কিনুন, বিক্রি করুন — নিশ্চিন্তে</Text>
          </View>
          {status === 'authed' ? (
            <Pressable onPress={() => router.push('/notifications')} accessibilityRole="button">
              <Badge label="Alerts" tone="brand" />
            </Pressable>
          ) : (
            <Button label="Log in" small onPress={() => router.push('/login')} />
          )}
        </View>

        <Pressable
          accessibilityRole="search"
          accessibilityLabel="Search listings"
          onPress={() => router.push('/search')}
          style={styles.searchBar}
        >
          <Text style={styles.searchPlaceholder}>Search phones, furniture, vehicles…</Text>
        </Pressable>

        {enforcement && enforcement.state !== 'none' ? (
          <Notice tone="danger">
            লেনদেন সীমিত: {enforcement.state}. বিস্তারিত দেখতে অ্যাকাউন্ট স্ট্যাটাস খুলুন.
          </Notice>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {TOP_CATEGORIES.map((category) => (
          <Pressable
            key={category.slug}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/search', params: { categorySlug: category.slug } })}
            style={styles.chip}
          >
            <Text style={styles.chipLabel}>{categoryLabel(category)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.section}>
        <SectionTitle>Trending now</SectionTitle>
        {error ? (
          <>
            <Notice tone="danger">{error}</Notice>
            <Button
              label="Retry"
              variant="secondary"
              onPress={() => {
                setLoading(true);
                void load();
              }}
            />
          </>
        ) : null}
        <View style={styles.grid}>
          {trending.map((listing) => (
            <View key={listing.id} style={styles.gridItem}>
              <ListingCard
                listing={listing}
                onPress={() => router.push(`/listings/${listing.id}`)}
              />
            </View>
          ))}
        </View>
        {!loading && trending.length === 0 ? (
          <Card tone="muted">
            <Text style={text.body}>এখনো কোনো লিস্টিং নেই। প্রথম বিক্রেতা হয়ে উঠুন!</Text>
          </Card>
        ) : null}
      </View>

      <View style={styles.section}>
        <SectionTitle>Quick actions</SectionTitle>
        <View style={styles.actions}>
          <Button label="Messages" variant="secondary" onPress={() => router.push('/chat')} />
          <Button label="Sell an item" onPress={() => router.push('/seller/new')} />
        </View>
        <Button label="Seller dashboard" variant="ghost" onPress={() => router.push('/seller')} />
        <Button label="Profile & settings" variant="ghost" onPress={() => router.push('/me')} />
        {config ? (
          <Text style={[text.caption, styles.version]}>
            API {config.apiVersion} · app {config.minVersion?.android ?? '—'}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroTitle: { fontSize: 24, fontWeight: '800', color: colors.brand700 },
  searchBar: {
    minHeight: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.ink100,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
  },
  searchPlaceholder: { color: colors.ink500, fontSize: 14 },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  chipLabel: { fontSize: 13, fontWeight: '600', color: colors.ink700 },
  section: { paddingHorizontal: spacing.lg, gap: spacing.md, marginTop: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  gridItem: { width: '47.5%' },
  actions: { flexDirection: 'row', gap: spacing.sm },
  version: { textAlign: 'center', marginTop: spacing.sm },
});
