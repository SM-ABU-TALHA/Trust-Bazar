import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Badge, Button, Card, Notice, Screen } from '@/components/ui';
import { ApiError, api, apiData } from '@/lib/api';
import { formatTaka, relativeTime } from '@/lib/format';
import { colors, radius, spacing, text } from '@/lib/theme';
import type { ChatMessage } from '@/lib/types';
import { useAuth } from '@/providers/auth-provider';

function clientId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function ChatThreadScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealedPhone, setRevealedPhone] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api<ChatMessage[], { nextCursor?: string | null }>(
        `/chat/threads/${id}/messages?limit=50`,
      );
      setMessages(result.data ?? []);
      setNextCursor(result.meta?.nextCursor ?? null);
      setError(null);
    } catch {
      setError('Messages could not load.');
    }
  }, [id]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
    }, 8000);
    return () => clearInterval(timer);
  }, [load]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/offer/${id}`)}>
          <Text style={styles.headerAction}>Offer</Text>
        </Pressable>
      ),
    });
  }, [navigation, router, id]);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setBusy(true);
    setError(null);
    try {
      await apiData<ChatMessage>(`/chat/threads/${id}/messages`, {
        method: 'POST',
        body: { clientMsgId: clientId(), body },
      });
      setDraft('');
      await load();
      listRef.current?.scrollToEnd({ animated: true });
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(apiError?.message ?? 'Message was not sent.');
    } finally {
      setBusy(false);
    }
  };

  const reveal = async () => {
    try {
      const result = await apiData<{ phone: string }>(`/chat/threads/${id}/reveal`, {
        method: 'POST',
      });
      setRevealedPhone(result.phone);
      setError(null);
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(apiError?.message ?? 'Phone reveal failed.');
    }
  };

  return (
    <Screen padded={false} scroll={false} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        {error ? (
          <View style={styles.banner}>
            <Notice tone="danger">{error}</Notice>
          </View>
        ) : null}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListHeaderComponent={
            nextCursor ? (
              <Card tone="muted">
                <Text style={text.caption}>Scroll history is paginated; older messages load on demand.</Text>
              </Card>
            ) : undefined
          }
          renderItem={({ item }) => {
            const mine = item.senderId === user?.id;
            if (item.kind === 'system') {
              return (
                <View style={styles.systemRow}>
                  <Text style={styles.systemText}>{item.body}</Text>
                </View>
              );
            }
            if (item.kind === 'offer') {
              return (
                <View style={[styles.bubbleRow, mine ? styles.rowRight : styles.rowLeft]}>
                  <Card tone="muted">
                    <Text style={text.caption}>Offer</Text>
                    <Text style={styles.offerAmount}>
                      {formatTaka(item.offer?.amount ?? 0)}
                    </Text>
                    <Badge label={item.offer?.status ?? 'pending'} tone="warning" />
                  </Card>
                </View>
              );
            }
            return (
              <View style={[styles.bubbleRow, mine ? styles.rowRight : styles.rowLeft]}>
                <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
                  <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{item.body}</Text>
                  <Text style={[text.caption, styles.time]}>{relativeTime(item.createdAt)}</Text>
                </View>
              </View>
            );
          }}
        />

        <View style={styles.footer}>
          {revealedPhone ? (
            <>
              <Notice tone="success">Seller phone: {revealedPhone} — use the dialer, then keep the deal in-app.</Notice>
              <Button label="Call the seller" small onPress={() => void Linking.openURL(`tel:${revealedPhone}`)} />
            </>
          ) : (
            <Button label="Reveal phone number" variant="ghost" small onPress={() => void reveal()} />
          )}
          <View style={styles.composer}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Write a message…"
              placeholderTextColor={colors.ink400}
              style={styles.input}
              multiline
              maxLength={1000}
            />
            <Button label="Send" small onPress={() => void send()} loading={busy} disabled={!draft.trim()} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  banner: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  list: { padding: spacing.lg, gap: spacing.sm },
  bubbleRow: { flexDirection: 'row' },
  rowLeft: { justifyContent: 'flex-start' },
  rowRight: { justifyContent: 'flex-end' },
  bubble: {
    maxWidth: '80%',
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 2,
  },
  bubbleMine: { backgroundColor: colors.brand600, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  bubbleText: { fontSize: 15, color: colors.ink800 },
  bubbleTextMine: { color: '#fff' },
  time: { alignSelf: 'flex-end' },
  systemRow: { alignItems: 'center', paddingVertical: spacing.xs },
  systemText: { fontSize: 12, color: colors.ink500 },
  offerAmount: { fontSize: 18, fontWeight: '700', color: colors.brand700 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.sm,
  },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    borderRadius: radius.md,
    backgroundColor: colors.ink100,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
    color: colors.ink900,
  },
  headerAction: { color: colors.brand700, fontWeight: '600' },
});
