import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Screen } from '@/components/ui';
import { APP_VERSION } from '@/lib/config';
import { colors, spacing, text } from '@/lib/theme';

export function ForceUpdate({ minVersion }: { minVersion: string | null }) {
  const open = (url: string) => {
    void Linking.openURL(url);
  };
  return (
    <Screen>
      <View style={styles.hero}>
        <Text style={text.h1}>Update required</Text>
        <Text style={[text.body, styles.copy]}>
          Your Trust Bazar app ({APP_VERSION}) is older than the supported version
          {minVersion ? ` (${minVersion})` : ''}. Update to keep your account and chats secure.
        </Text>
      </View>
      <Card>
        <Button label="Open Play Store" onPress={() => open('https://play.google.com/store/apps/details?id=com.trustbazar.app')} />
        <Button
          label="Open App Store"
          variant="secondary"
          onPress={() => open('https://apps.apple.com/app/id000000000')}
        />
      </Card>
      <Text style={[text.caption, styles.footer]}>
        আপনার অ্যাপটি পুরোনো। চালিয়ে যেতে নতুন সংস্করণ ইনস্টল করুন।
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: spacing.xxl, gap: spacing.sm },
  copy: { lineHeight: 22 },
  footer: { textAlign: 'center', color: colors.ink500 },
});
