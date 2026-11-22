import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { formatTaka, relativeTime } from '@/lib/format';
import { colors, radius, spacing, text } from '@/lib/theme';
import type { ListingCard as ListingCardModel } from '@/lib/types';

export function ListingCard(props: { listing: ListingCardModel; onPress: () => void }) {
  const { listing } = props;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={listing.title}
      onPress={props.onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {listing.heroMediaUrl ? (
        <Image source={{ uri: listing.heroMediaUrl }} style={styles.hero} resizeMode="cover" />
      ) : (
        <View style={[styles.hero, styles.heroFallback]}>
          <Text style={styles.heroFallbackText}>Trust Bazar</Text>
        </View>
      )}
      <View style={styles.body}>
        <Text numberOfLines={2} style={styles.title}>
          {listing.title}
        </Text>
        <Text style={styles.price}>{formatTaka(listing.price)}</Text>
        <View style={styles.metaRow}>
          {listing.district ? <Text style={text.caption}>{listing.district}</Text> : null}
          <Text style={text.caption}>{relativeTime(listing.createdAt)}</Text>
        </View>
        {listing.boosted ? (
          <View style={styles.boost}>
            <Text style={styles.boostLabel}>Boosted</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.85 },
  hero: { width: '100%', aspectRatio: 1.15, backgroundColor: colors.ink100 },
  heroFallback: { alignItems: 'center', justifyContent: 'center' },
  heroFallbackText: { color: colors.ink400, fontWeight: '600' },
  body: { padding: spacing.md, gap: spacing.xs },
  title: { fontSize: 14, fontWeight: '600', color: colors.ink800, minHeight: 38 },
  price: { fontSize: 16, fontWeight: '700', color: colors.brand700 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  boost: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accent50,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  boostLabel: { fontSize: 10, fontWeight: '700', color: colors.accent700 },
});
