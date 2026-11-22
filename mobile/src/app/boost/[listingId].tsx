import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, Card, Heading, Loading, Notice, Screen } from '@/components/ui';
import { ApiError, api, apiData } from '@/lib/api';
import { formatTaka } from '@/lib/format';
import { paymentProviders } from '@/lib/constants';
import { colors, spacing, text } from '@/lib/theme';
import type { BoostPackage } from '@/lib/types';

interface CheckoutResult {
  paymentId: string;
  state: string;
  gatewayUrl?: string | null;
  creditApplied: number;
  amount: number;
}

function idempotencyKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export default function BoostScreen() {
  const { listingId } = useLocalSearchParams<{ listingId: string }>();
  const [packages, setPackages] = useState<BoostPackage[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [provider, setProvider] = useState<'bkash' | 'nagad'>('bkash');
  const [checkout, setCheckout] = useState<CheckoutResult | null>(null);
  const [state, setState] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiData<BoostPackage[]>('/boost/packages')
      .then((items) => {
        setPackages(items ?? []);
        setSelected(items?.[0]?.id ?? null);
      })
      .catch(() => setError('Boost packages could not load.'));
  }, []);

  useEffect(() => {
    if (!checkout) return;
    const timer = setInterval(async () => {
      try {
        const payment = await apiData<{ state: string }>(`/payments/${checkout.paymentId}`);
        setState(payment.state);
        if (['succeeded', 'failed', 'refunded'].includes(payment.state)) clearInterval(timer);
      } catch {
        // Keep polling; transient network failures are expected.
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [checkout]);

  const pay = async () => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const result = await apiData<CheckoutResult>('/boost/checkout', {
        method: 'POST',
        idempotencyKey: idempotencyKey(),
        body: { listingId, packageId: selected, provider },
      });
      setCheckout(result);
      setState(result.state);
      if (result.gatewayUrl) await Linking.openURL(result.gatewayUrl);
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(apiError?.message ?? 'Checkout could not start.');
    } finally {
      setBusy(false);
    }
  };

  const refreshPayment = async () => {
    if (!checkout) return;
    try {
      const result = await api<{ state: string }>(`/payments/${checkout.paymentId}`);
      setState(result.data.state);
    } catch {
      setError('Payment status could not be refreshed.');
    }
  };

  return (
    <Screen>
      <Heading subtitle="বুস্ট করলে লিস্টিং বেশি মানুষের কাছে পৌঁছাবে।">Boost listing</Heading>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {packages.length === 0 && !error ? <Loading label="Loading packages…" /> : null}

      {packages.map((item) => (
        <Card key={item.id} tone={selected === item.id ? 'muted' : 'default'}>
          <View style={styles.row}>
            <View style={styles.rowBody}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={text.caption}>{item.description}</Text>
              <Text style={text.caption}>{item.durationDays} days</Text>
            </View>
            <View style={styles.priceCol}>
              <Text style={styles.price}>{formatTaka(item.price)}</Text>
              <Button
                label={selected === item.id ? 'Selected' : 'Choose'}
                small
                variant={selected === item.id ? 'primary' : 'secondary'}
                onPress={() => setSelected(item.id)}
              />
            </View>
          </View>
        </Card>
      ))}

      <Text style={text.label}>Pay with</Text>
      <View style={styles.row}>
        {paymentProviders.map((item) => (
          <Button
            key={item.value}
            label={item.label}
            small
            variant={provider === item.value ? 'primary' : 'secondary'}
            onPress={() => setProvider(item.value)}
          />
        ))}
      </View>

      <Button label="Pay & boost" onPress={() => void pay()} loading={busy} disabled={!selected} />

      {checkout ? (
        <Card>
          <Text style={text.caption}>Payment {checkout.paymentId}</Text>
          <Badge
            label={state ?? checkout.state}
            tone={state === 'succeeded' ? 'success' : state === 'failed' ? 'danger' : 'warning'}
          />
          {checkout.creditApplied > 0 ? (
            <Text style={text.caption}>Credit applied: {formatTaka(checkout.creditApplied)}</Text>
          ) : null}
          <Text style={text.caption}>Amount: {formatTaka(checkout.amount)}</Text>
          <Button label="Refresh status" variant="secondary" small onPress={() => void refreshPayment()} />
          {state === 'succeeded' ? <Notice tone="success">Boost activated. Your listing is now promoted.</Notice> : null}
        </Card>
      ) : null}
      <Text style={[text.caption, styles.help]}>
        bKash/Nagad পেমেন্ট গেটওয়েতে সম্পন্ন করুন, তারপর অ্যাপে ফিরে স্ট্যাটাস দেখুন।
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  rowBody: { flex: 1, gap: 2 },
  priceCol: { alignItems: 'flex-end', gap: spacing.xs },
  name: { fontSize: 16, fontWeight: '600', color: colors.ink900 },
  price: { fontSize: 16, fontWeight: '700', color: colors.brand700 },
  help: { textAlign: 'center', marginTop: spacing.sm },
});
