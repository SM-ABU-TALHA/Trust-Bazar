import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, Notice, Screen } from '@/components/ui';
import { colors, spacing, text } from '@/lib/theme';
import { useAuth } from '@/providers/auth-provider';

const points = [
  {
    title: 'Verified people',
    body: 'NID-verified buyers and sellers reduce fraud and scams (Porichoy e-KYC).',
    bn: 'এনআইডি যাচাইকৃত ক্রেতা-বিক্রেতা',
  },
  {
    title: 'Safe chat & offers',
    body: 'Talk inside Trust Bazar, send offers, reveal a number only when you are ready.',
    bn: 'নিরাপদ চ্যাট ও অফার',
  },
  {
    title: 'Protected deals',
    body: 'Confirm deals, report problems and escalate to support with SLA-backed response.',
    bn: 'ডিল কনফার্মেশন ও সাপোর্ট',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { completeOnboarding } = useAuth();

  const start = async () => {
    await completeOnboarding();
    router.replace('/');
  };

  return (
    <Screen>
      <View style={styles.hero}>
        <Text style={styles.logo}>Trust Bazar</Text>
        <Text style={[text.body, styles.tagline]}>
          বাংলাদেশের বিশ্বস্ত মার্কেটপ্লেস — যাচাইকৃত মানুষের সাথে নিশ্চিন্তে লেনদেন।
        </Text>
      </View>

      {points.map((point) => (
        <Card key={point.title}>
          <Text style={styles.cardTitle}>{point.title}</Text>
          <Text style={text.body}>{point.body}</Text>
          <Text style={text.caption}>{point.bn}</Text>
        </Card>
      ))}

      <Notice>
        আমরা কখনোই আপনার NID ছবি বা চ্যাট অন্য ব্যবহারকারীর সাথে শেয়ার করি না।
      </Notice>

      <Button label="Get started" onPress={() => void start()} />
      <Button label="I already have an account" variant="ghost" onPress={() => router.push('/login')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: spacing.xxl, marginBottom: spacing.sm, gap: spacing.sm },
  logo: { fontSize: 34, fontWeight: '800', color: colors.brand700 },
  tagline: { lineHeight: 24 },
  cardTitle: { fontSize: 16, fontWeight: '600', color: colors.ink900 },
});
