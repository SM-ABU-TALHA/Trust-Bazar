import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { Button, Card, Heading, Notice, Screen, TextField } from '@/components/ui';
import { ApiError, apiData } from '@/lib/api';
import { formatTaka } from '@/lib/format';
import { text } from '@/lib/theme';
import type { Offer } from '@/lib/types';

export default function OfferScreen() {
  const router = useRouter();
  const { threadId } = useLocalSearchParams<{ threadId: string }>();
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Offer | null>(null);

  const submit = async () => {
    const value = Number(amount.replace(/[^\d]/g, ''));
    if (!Number.isFinite(value) || value < 1) {
      setError('Enter a valid amount.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const offer = await apiData<Offer>(`/chat/threads/${threadId}/offers`, {
        method: 'POST',
        body: { amount: value },
      });
      setCreated(offer);
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(apiError?.message ?? 'Offer could not be sent.');
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <Screen>
        <Heading subtitle="বিক্রেতা চাইলে গ্রহণ বা প্রত্যাখ্যান করতে পারবেন।">Offer sent</Heading>
        <Card>
          <Text style={text.body}>Amount</Text>
          <Text style={[text.h2]}>{formatTaka(created.amount)}</Text>
          <Text style={text.caption}>Status: {created.status}</Text>
        </Card>
        <Button label="Back to chat" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Heading subtitle="সঠিক মূল্য দিন — অফার চ্যাটে পৌঁছে যাবে।">Make an offer</Heading>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Card>
        <TextField
          label="Your offer (৳)"
          value={amount}
          onChangeText={setAmount}
          keyboardType="number-pad"
          placeholder="5000"
          editable={!busy}
        />
        <Button label="Send offer" onPress={() => void submit()} loading={busy} disabled={!amount.trim()} />
      </Card>
      <Notice>অফার পাঠালে লিস্টিংয়ের ভেতরেই লেনদেন চালিয়ে যান।</Notice>
    </Screen>
  );
}
