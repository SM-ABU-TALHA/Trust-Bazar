import { useRouter } from 'expo-router';
import { Text } from 'react-native';

import { Badge, Button, Card, Heading, Notice, Screen } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { text } from '@/lib/theme';
import { useAuth } from '@/providers/auth-provider';

export default function EnforcementScreen() {
  const router = useRouter();
  const { user, refreshMe } = useAuth();
  const enforcement = user?.enforcement ?? { state: 'none' as const };

  const tone =
    enforcement.state === 'none'
      ? 'success'
      : enforcement.state === 'warned'
        ? 'warning'
        : 'danger';

  return (
    <Screen>
      <Heading subtitle="আপনার অ্যাকাউন্টের অবস্থা ও বিধিনিষেধ এখানে দেখা যাবে।">Account status</Heading>

      <Card>
        <Badge label={enforcement.state} tone={tone} />
        {enforcement.reasonCode ? <Text style={text.body}>Reason: {enforcement.reasonCode}</Text> : null}
        {enforcement.until ? (
          <Text style={text.body}>Restriction ends: {formatDate(enforcement.until)}</Text>
        ) : null}
        {enforcement.state === 'none' ? (
          <Text style={text.body}>কোনো বিধিনিষেধ নেই। ভালো থাকুন!</Text>
        ) : null}
      </Card>

      {enforcement.state !== 'none' ? (
        <>
          <Notice tone="danger">
            সাসপেন্ড বা ব্যান থাকলে নতুন লিস্টিং, চ্যাট বা বুস্ট করা যাবে না। Appeals সীমিত সময়ের মধ্যে করুন।
          </Notice>
          <Button label="Submit an appeal" onPress={() => router.push('/appeals')} />
          <Button label="Contact support" variant="secondary" onPress={() => router.push('/support')} />
        </>
      ) : null}

      <Button label="Refresh status" variant="ghost" onPress={() => void refreshMe()} />
    </Screen>
  );
}
