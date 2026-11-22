import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, EmptyState, Loading, Notice, Screen } from '@/components/ui';
import { api, apiData } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { colors, radius, spacing, text } from '@/lib/theme';
import type { NotificationItem } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

export default function NotificationsScreen() {
  const { registerPush } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api<NotificationItem[], { unread?: number }>('/notifications?limit=30');
      setItems(result.data ?? []);
      setUnread(result.meta?.unread ?? 0);
      setError(null);
    } catch {
      setError('Notifications could not load.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (item: NotificationItem) => {
    if (item.read) return;
    try {
      await apiData(`/notifications/${item.id}/read`, { method: 'POST' });
      setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, read: true } : entry)));
      setUnread((current) => Math.max(0, current - 1));
    } catch {
      setError('Could not mark the notification as read.');
    }
  };

  return (
    <Screen padded={false} scroll={false}>
      <View style={styles.header}>
        <Text style={text.h2}>Inbox</Text>
        <Badge label={`${unread} unread`} tone={unread > 0 ? 'brand' : 'neutral'} />
        <Button label="Enable push" small variant="secondary" onPress={() => void registerPush()} />
      </View>
      {error ? (
        <View style={styles.pad}>
          <Notice tone="danger">{error}</Notice>
        </View>
      ) : null}
      {loading ? <Loading label="Loading notifications…" /> : null}
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => void markRead(item)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.row, !item.read && styles.unreadRow, pressed && styles.pressed]}
          >
            <View style={styles.rowBody}>
              <Text style={styles.title}>{item.title ?? item.type}</Text>
              <Text style={text.body}>{item.body}</Text>
              <Text style={text.caption}>{relativeTime(item.createdAt)}</Text>
            </View>
            {!item.read ? <View style={styles.dot} /> : null}
          </Pressable>
        )}
        ListEmptyComponent={
          loading ? undefined : <EmptyState title="All caught up" description="নতুন নোটিফিকেশন এখানে দেখা যাবে।" />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.surface,
  },
  pad: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  list: { padding: spacing.lg, gap: spacing.sm },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: spacing.lg,
  },
  unreadRow: { borderColor: colors.brand200, backgroundColor: '#f6fffb' },
  pressed: { opacity: 0.8 },
  rowBody: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '600', color: colors.ink900 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand600, marginTop: 6 },
});
