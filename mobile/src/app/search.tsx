import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ListingCard } from '@/components/listing-card';
import { Button, Card, Notice, Screen, TextField } from '@/components/ui';
import { searchListings, apiData } from '@/lib/api';
import { categoryObjectId, findCategoryBySlug, categoryLabel } from '@/lib/categories';
import { conditions as conditionsFallback } from '@/lib/constants';
import { colors, radius, spacing, text } from '@/lib/theme';
import type { SearchResult } from '@/lib/types';

export default function SearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ categorySlug?: string; q?: string }>();
  const category = params.categorySlug ? findCategoryBySlug(params.categorySlug) : null;

  const [query, setQuery] = useState(params.q ?? '');
  const [district, setDistrict] = useState('');
  const [condition, setCondition] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const title = useMemo(() => (category ? categoryLabel(category) : 'All listings'), [category]);

  const run = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const categoryId = params.categorySlug
        ? await categoryObjectId(String(params.categorySlug))
        : undefined;
      const response = await apiData<SearchResult>(
        searchListings({
          q: query.trim() || undefined,
          categoryId,
          district: district.trim() || undefined,
          condition: condition ?? undefined,
          page: 1,
          limit: 20,
        }),
        { auth: false },
      );
      setResult(response);
    } catch {
      setError('Search failed. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }, [params.categorySlug, query, district, condition]);

  useEffect(() => {
    void run();
  }, [run]);

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Text style={text.h2}>{title}</Text>
        <TextField
          label="Keyword"
          placeholder="iPhone, sofa, bike…"
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          onSubmitEditing={() => void run()}
        />
        <TextField
          label="District"
          placeholder="Dhaka"
          value={district}
          onChangeText={setDistrict}
          autoCapitalize="words"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {conditionsFallback.map((item) => (
            <Pressable
              key={item.value}
              accessibilityRole="button"
              accessibilityState={{ selected: condition === item.value }}
              onPress={() => setCondition((current) => (current === item.value ? null : item.value))}
              style={[styles.chip, condition === item.value && styles.chipActive]}
            >
              <Text style={[styles.chipLabel, condition === item.value && styles.chipLabelActive]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        <Button label="Apply filters" onPress={() => void run()} loading={busy} />
      </View>

      <View style={styles.results}>
        {result?.degraded ? (
          <Notice>Search is running in fallback mode — results may be less precise.</Notice>
        ) : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {result ? (
          <Text style={text.caption}>
            {result.total} result{result.total === 1 ? '' : 's'}
          </Text>
        ) : null}
        <View style={styles.grid}>
          {(result?.items ?? []).map((listing) => (
            <View key={listing.id} style={styles.gridItem}>
              <ListingCard listing={listing} onPress={() => router.push(`/listings/${listing.id}`)} />
            </View>
          ))}
        </View>
        {result && result.items.length === 0 ? (
          <Card tone="muted">
            <Text style={text.body}>কোনো লিস্টিং পাওয়া যায়নি। ফিল্টার বদলে আবার চেষ্টা করুন।</Text>
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
  chips: { gap: spacing.sm, paddingVertical: spacing.xs },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  chipLabel: { fontSize: 13, color: colors.ink600, fontWeight: '600' },
  chipLabelActive: { color: '#fff' },
  results: { paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  gridItem: { width: '47.5%' },
});
