import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Switch, Text, View } from 'react-native';

import { Badge, Button, Card, Heading, Notice, Screen, SectionTitle } from '@/components/ui';
import { ApiError, apiData } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { colors, spacing, text } from '@/lib/theme';
import { useAuth } from '@/providers/auth-provider';

type Prefs = { push: boolean; sms: boolean; digest: boolean; lang: 'bn' | 'en' };

const DEFAULT_PREFS: Prefs = { push: true, sms: true, digest: false, lang: 'bn' };

export default function ProfileScreen() {
  const router = useRouter();
  const { user, signOut, refreshMe } = useAuth();
  const [draft, setDraft] = useState<Prefs | null>(null);
  const [error, setError] = useState<string | null>(null);
  const prefs = draft ?? user?.notificationPrefs ?? DEFAULT_PREFS;

  const savePrefs = async (next: Prefs) => {
    setDraft(next);
    try {
      await apiData('/me/notification-prefs', { method: 'PATCH', body: next });
      setError(null);
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(apiError?.message ?? 'Preferences could not be saved.');
    }
  };

  return (
    <Screen>
      <Heading subtitle={user?.phone ?? 'Log in to manage your account'}>Profile</Heading>
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Card>
        <Text style={styles.name}>{user?.profile.displayName ?? 'Trust Bazar user'}</Text>
        <Text style={text.caption}>Member since {formatDate(user?.profile.memberSince ?? null)}</Text>
        <View style={styles.badges}>
          {(user?.roles ?? []).map((role) => (
            <Badge key={role} label={role} tone={role === 'verifiedBuyer' ? 'success' : 'neutral'} />
          ))}
        </View>
      </Card>

      <SectionTitle>Verification & safety</SectionTitle>
      <Button label="KYC / NID verification" variant="secondary" onPress={() => router.push('/kyc')} />
      <Button label="Account status & enforcement" variant="secondary" onPress={() => router.push('/enforcement')} />
      <Button label="Submit an appeal" variant="secondary" onPress={() => router.push('/appeals')} />

      <SectionTitle>Notifications</SectionTitle>
      <Card>
        <ToggleRow
          label="Push notifications"
          value={prefs.push}
          onChange={(value) => void savePrefs({ ...prefs, push: value })}
        />
        <ToggleRow
          label="SMS alerts"
          value={prefs.sms}
          onChange={(value) => void savePrefs({ ...prefs, sms: value })}
        />
        <ToggleRow
          label="Weekly digest"
          value={prefs.digest}
          onChange={(value) => void savePrefs({ ...prefs, digest: value })}
        />
        <ToggleRow
          label="English UI (Bengali by default)"
          value={prefs.lang === 'en'}
          onChange={(value) => void savePrefs({ ...prefs, lang: value ? 'en' : 'bn' })}
        />
      </Card>

      <SectionTitle>Selling & support</SectionTitle>
      <Button label="Seller dashboard" variant="secondary" onPress={() => router.push('/seller')} />
      <Button label="Support tickets" variant="secondary" onPress={() => router.push('/support')} />
      <Button
        label="Privacy policy"
        variant="ghost"
        onPress={() => void Linking.openURL('https://trustbazar.com/privacy')}
      />

      <Button
        label="Log out"
        variant="danger"
        onPress={async () => {
          await signOut();
          router.replace('/');
        }}
      />
      <Button label="Refresh profile" variant="ghost" onPress={() => void refreshMe()} />
    </Screen>
  );
}

function ToggleRow(props: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.toggleLabel}>{props.label}</Text>
      <Switch
        value={props.value}
        onValueChange={props.onChange}
        trackColor={{ true: colors.brand500, false: colors.ink300 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 18, fontWeight: '700', color: colors.ink900 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  toggleLabel: { fontSize: 14, color: colors.ink700, flex: 1 },
});
