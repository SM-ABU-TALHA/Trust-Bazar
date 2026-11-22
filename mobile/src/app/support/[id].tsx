import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Badge, Button, Loading, Notice, Screen } from '@/components/ui';
import { ApiError, apiData } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { colors, radius, spacing, text } from '@/lib/theme';

interface TicketMessage {
  id: string;
  authorType: string;
  body: string;
  createdAt: string | null;
}

export default function SupportTicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMessages(await apiData<TicketMessage[]>(`/support/tickets/${id}/messages`));
      setError(null);
    } catch {
      setError('Ticket thread could not load.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const reply = async () => {
    const body = draft.trim();
    if (!body) return;
    setBusy(true);
    setError(null);
    try {
      await apiData(`/support/tickets/${id}/messages`, { method: 'POST', body: { body } });
      setDraft('');
      await load();
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(apiError?.message ?? 'Reply could not be sent.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen padded={false}>
      <View style={styles.thread}>
        {loading ? <Loading label="Loading thread…" /> : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {messages.map((message) => {
          const support = message.authorType !== 'user';
          return (
            <View key={message.id} style={[styles.row, support ? styles.left : styles.right]}>
              <View style={[styles.bubble, support ? styles.bubbleSupport : styles.bubbleUser]}>
                <Text style={[styles.body, !support && styles.bodyUser]}>{message.body}</Text>
                <Text style={text.caption}>
                  {support ? 'Support' : 'You'} · {relativeTime(message.createdAt)}
                </Text>
              </View>
            </View>
          );
        })}
        {messages.length === 0 && !loading ? (
          <Badge label="No messages yet" />
        ) : null}
      </View>

      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Reply to support…"
          placeholderTextColor={colors.ink400}
          style={styles.input}
          multiline
          maxLength={4000}
        />
        <Button label="Send" small onPress={() => void reply()} loading={busy} disabled={!draft.trim()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  thread: { padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row' },
  left: { justifyContent: 'flex-start' },
  right: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '85%', borderRadius: radius.lg, padding: spacing.md, gap: 2 },
  bubbleSupport: {
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  bubbleUser: { backgroundColor: colors.brand600 },
  body: { fontSize: 15, color: colors.ink800 },
  bodyUser: { color: '#fff' },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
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
});
