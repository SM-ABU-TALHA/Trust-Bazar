import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, Card, Heading, Notice, Screen, TextField } from '@/components/ui';
import { ApiError, apiData } from '@/lib/api';
import { colors, radius, spacing, text } from '@/lib/theme';

const APPEAL_TYPES = [
  { value: 'kyc', label: 'KYC rejection' },
  { value: 'enforcement', label: 'Suspension / ban' },
  { value: 'delisting', label: 'Listing removed' },
] as const;

interface AppealResult {
  id: string;
  status: string;
  slaDue?: string | null;
}

export default function AppealsScreen() {
  const [type, setType] = useState<(typeof APPEAL_TYPES)[number]['value']>('kyc');
  const [referenceId, setReferenceId] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AppealResult | null>(null);

  const submit = async () => {
    const reference = referenceId.trim();
    if (!/^[a-f\d]{24}$/i.test(reference)) {
      setError('Reference ID must be the 24-character ID from the rejection/decision notice.');
      return;
    }
    if (message.trim().length < 20) {
      setError('Explain your case in at least 20 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const appeal = await apiData<AppealResult>('/appeals', {
        method: 'POST',
        body: { type, referenceId: reference, message: message.trim() },
      });
      setResult(appeal);
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(apiError?.message ?? 'Appeal could not be submitted.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Heading subtitle="সিদ্ধান্তের বিরুদ্ধে আপিল করুন — সিনিয়র টিম SLA-র মধ্যে দেখবে।">Appeal a decision</Heading>
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {result ? (
        <Card>
          <Text style={text.h2}>Appeal submitted</Text>
          <Badge label={result.status} tone="warning" />
          <Text style={text.caption}>Appeal ID: {result.id}</Text>
          {result.slaDue ? <Text style={text.caption}>Decision expected by {result.slaDue}</Text> : null}
          <Notice>সিদ্ধান্ত হলে নোটিফিকেশন পাবেন। একই বিষয়ে বারবার আপিল করলে সীমাবদ্ধতা 적용 হতে পারে।</Notice>
        </Card>
      ) : (
        <Card>
          <Text style={text.label}>Appeal type</Text>
          <View style={styles.chips}>
            {APPEAL_TYPES.map((item) => (
              <Pressable
                key={item.value}
                accessibilityRole="button"
                accessibilityState={{ selected: type === item.value }}
                onPress={() => setType(item.value)}
                style={[styles.chip, type === item.value && styles.chipActive]}
              >
                <Text style={[styles.chipLabel, type === item.value && styles.chipLabelActive]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextField
            label="Reference ID"
            value={referenceId}
            onChangeText={setReferenceId}
            autoCapitalize="none"
            placeholder="24-character ID"
            editable={!busy}
          />
          <TextField
            label="Your message"
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={6}
            style={styles.multiline}
            maxLength={4000}
            editable={!busy}
          />
          <Button label="Submit appeal" onPress={() => void submit()} loading={busy} />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  chipLabel: { fontSize: 13, fontWeight: '600', color: colors.ink600 },
  chipLabelActive: { color: '#fff' },
  multiline: { minHeight: 120, textAlignVertical: 'top', paddingTop: spacing.md },
});
