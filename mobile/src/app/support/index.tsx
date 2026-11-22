import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, Card, EmptyState, Heading, Notice, Screen, TextField } from '@/components/ui';
import { ApiError, apiData } from '@/lib/api';
import { supportCategories } from '@/lib/constants';
import { relativeTime } from '@/lib/format';
import { colors, radius, spacing, text } from '@/lib/theme';
import type { SupportTicket } from '@/lib/types';

export default function SupportScreen() {
  const router = useRouter();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [category, setCategory] = useState<string>('account');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setTickets(await apiData<SupportTicket[]>('/me/support/tickets'));
    } catch {
      setError('Tickets could not load.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const create = async () => {
    if (subject.trim().length < 5 || body.trim().length < 10) {
      setError('Subject (5+) and message (10+) are required.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const ticket = await apiData<{ id: string }>('/support/tickets', {
        method: 'POST',
        body: { subject: subject.trim(), body: body.trim(), category },
      });
      setCreatedId(ticket.id);
      setSubject('');
      setBody('');
      await load();
      router.push(`/support/${ticket.id}`);
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(apiError?.message ?? 'Ticket could not be created.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Heading subtitle="সমস্যা লিখুন — সাপোর্ট টিম SLA অনুযায়ী সাড়া দেবে।">Support</Heading>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {createdId ? <Notice tone="success">Ticket created. Opening the thread…</Notice> : null}

      <Card>
        <Text style={text.label}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {supportCategories.map((item) => (
            <Pressable
              key={item.value}
              accessibilityRole="button"
              accessibilityState={{ selected: category === item.value }}
              onPress={() => setCategory(item.value)}
              style={[styles.chip, category === item.value && styles.chipActive]}
            >
              <Text style={[styles.chipLabel, category === item.value && styles.chipLabelActive]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        <TextField label="Subject" value={subject} onChangeText={setSubject} maxLength={140} editable={!busy} />
        <TextField
          label="Message"
          value={body}
          onChangeText={setBody}
          multiline
          numberOfLines={5}
          style={styles.multiline}
          maxLength={4000}
          editable={!busy}
        />
        <Button label="Create ticket" onPress={() => void create()} loading={busy} />
      </Card>

      <Text style={text.h2}>Your tickets</Text>
      {tickets.length === 0 ? (
        <EmptyState title="No tickets yet" description="সমস্যা হলে উপরে টিকিট খুলুন।" />
      ) : null}
      {tickets.map((ticket) => (
        <Pressable
          key={ticket.id}
          accessibilityRole="button"
          onPress={() => router.push(`/support/${ticket.id}`)}
          style={({ pressed }) => [styles.ticket, pressed && styles.pressed]}
        >
          <View style={styles.ticketBody}>
            <Text style={styles.ticketSubject} numberOfLines={1}>
              {ticket.subject}
            </Text>
            <Text style={text.caption}>
              {ticket.category} · {relativeTime(ticket.createdAt)}
            </Text>
          </View>
          <Badge
            label={ticket.status}
            tone={
              ticket.status === 'resolved' || ticket.status === 'closed'
                ? 'success'
                : ticket.status === 'open'
                  ? 'brand'
                  : 'warning'
            }
          />
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  chipActive: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  chipLabel: { fontSize: 13, fontWeight: '600', color: colors.ink600 },
  chipLabelActive: { color: '#fff' },
  multiline: { minHeight: 110, textAlignVertical: 'top', paddingTop: spacing.md },
  ticket: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: spacing.lg,
  },
  pressed: { opacity: 0.8 },
  ticketBody: { flex: 1, gap: 2 },
  ticketSubject: { fontSize: 15, fontWeight: '600', color: colors.ink900 },
});
