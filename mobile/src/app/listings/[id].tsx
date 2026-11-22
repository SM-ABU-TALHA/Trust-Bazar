import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, Card, Loading, Notice, Screen, SectionTitle } from '@/components/ui';
import { ApiError, apiData } from '@/lib/api';
import { conditionLabel, formatDate, formatTaka } from '@/lib/format';
import { colors, spacing, text } from '@/lib/theme';
import type { ListingDetail } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

export default function ListingDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status } = useAuth();
  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setListing(await apiData<ListingDetail>(`/listings/${id}`, { auth: false }));
      setError(null);
    } catch {
      setError('This listing could not be loaded. It may have been removed.');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const requireLogin = () => {
    if (status !== 'authed') {
      router.push('/login');
      return false;
    }
    return true;
  };

  const startThread = async (thenOffer: boolean) => {
    if (!requireLogin()) return;
    setBusy(true);
    setError(null);
    try {
      const thread = await apiData<{ id?: string; threadId?: string }>('/chat/threads', {
        method: 'POST',
        body: { listingId: id },
      });
      const threadId = thread.id ?? thread.threadId;
      if (!threadId) throw new Error('missing thread');
      router.push(thenOffer ? `/offer/${threadId}` : `/chat/${threadId}`);
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(
        apiError?.code === 'kyc_required'
          ? 'Buyer NID verification is required before chatting. Open Verification to finish it.'
          : apiError?.message ?? 'Could not start the chat.',
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleFavorite = async () => {
    if (!requireLogin()) return;
    try {
      await apiData(`/listings/${id}/favorite`, { method: 'POST' });
      setError(null);
    } catch {
      setError('Could not save this listing.');
    }
  };

  if (!listing) {
    return (
      <Screen>
        {error ? <Notice tone="danger">{error}</Notice> : <Loading label="Loading listing…" />}
      </Screen>
    );
  }

  return (
    <Screen padded={false} edges={['bottom']}>
      {listing.media.length > 0 ? (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
          {listing.media.map((media) =>
            media.url ? (
              <Image key={media.id} source={{ uri: media.url }} style={styles.hero} resizeMode="cover" />
            ) : null,
          )}
        </ScrollView>
      ) : null}

      <View style={styles.body}>
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {listing.boost.active ? <Badge label="Boosted" tone="warning" /> : null}
        <Text style={text.h2}>{listing.title}</Text>
        <Text style={styles.price}>{formatTaka(listing.price)}</Text>
        <View style={styles.metaRow}>
          <Badge label={conditionLabel(listing.condition)} />
          {listing.district ? <Badge label={listing.district} /> : null}
          <Badge label={`${listing.stats.views} views`} />
        </View>

        <Card>
          <Text style={styles.sellerName}>{listing.seller.displayName ?? 'Trust Bazar seller'}</Text>
          <Text style={text.caption}>
            {listing.seller.verified ? 'NID verified · ' : 'Not verified · '}
            Member since {formatDate(listing.seller.memberSince)}
          </Text>
        </Card>

        <SectionTitle>Description</SectionTitle>
        <Text style={[text.body, styles.description]}>{listing.description}</Text>

        <View style={styles.actions}>
          <Button label="Chat with seller" onPress={() => void startThread(false)} loading={busy} />
          <Button label="Make an offer" variant="secondary" onPress={() => void startThread(true)} />
          <Button label="Save listing" variant="ghost" onPress={() => void toggleFavorite()} />
        </View>

        <Notice tone="success">
          Trust Bazar-এর বাইরে পেমেন্ট করবেন না। চ্যাটেই ডিল নিশ্চিত করুন।
        </Notice>
        <Button label="Verification (buyer NID)" variant="ghost" onPress={() => router.push('/kyc')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { width: 360, height: 300, backgroundColor: colors.ink100 },
  body: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.ink50,
  },
  price: { fontSize: 26, fontWeight: '800', color: colors.brand700 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  sellerName: { fontSize: 16, fontWeight: '600', color: colors.ink800 },
  description: { lineHeight: 22 },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
