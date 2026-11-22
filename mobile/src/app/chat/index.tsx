import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, EmptyState, Loading, Notice, Screen } from '@/components/ui';
import { apiData } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { colors, radius, spacing, text } from '@/lib/theme';
import type { ThreadSummary } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

export default function ChatInboxScreen() {
  const router = useRouter();
  const { status } = useAuth();
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (status === 'guest') {
        setLoading(false);
        return undefined;
      }
      apiData<ThreadSummary[]>('/chat/threads')
        .then((items) => {
          if (active) setThreads(items ?? []);
        })
        .catch(() => {
          if (active) setError('Messages could not load.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [status]),
  );

  if (status === 'guest') {
    return (
      <Screen>
        <EmptyState
          title="Log in to see your messages"
          description="আপনার চ্যাট দেখতে লগইন করুন।"
          action={<Button label="Log in" onPress={() => router.push('/login')} />}
        />
      </Screen>
    );
  }

  return (
    <Screen padded={false} scroll={false}>
      {loading ? <Loading label="Loading chats…" /> : null}
      {error ? (
        <View style={styles.error}>
          <Notice tone="danger">{error}</Notice>
        </View>
      ) : null}
      <FlatList
        data={threads}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/chat/${item.id}`)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <View style={styles.rowBody}>
              <Text style={styles.name} numberOfLines={1}>
                {item.otherParty.displayName ?? 'Trust Bazar user'}
              </Text>
              <Text style={text.caption} numberOfLines={1}>
                {item.listing?.title ?? 'Listing removed'}
              </Text>
              <Text style={styles.last} numberOfLines={1}>
                {item.lastMessage?.body ?? 'No messages yet'}
              </Text>
            </View>
            <View style={styles.rowMeta}>
              <Text style={text.caption}>{relativeTime(item.lastMessage?.createdAt ?? null)}</Text>
              {item.unread > 0 ? <Badge label={String(item.unread)} tone="brand" /> : null}
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          loading ? undefined : (
            <EmptyState
              title="No conversations yet"
              description="কোনো লিস্টিংয়ে আগ্রহ দেখালে চ্যাট শুরু হবে।"
            />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.sm },
  row: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: spacing.lg,
    gap: spacing.md,
  },
  pressed: { opacity: 0.8 },
  rowBody: { flex: 1, gap: 2 },
  rowMeta: { alignItems: 'flex-end', gap: spacing.xs },
  name: { fontSize: 15, fontWeight: '600', color: colors.ink900 },
  last: { fontSize: 13, color: colors.ink600 },
  error: { padding: spacing.lg },
});
