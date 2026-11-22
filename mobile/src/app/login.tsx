import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Button, Card, Heading, Notice, Screen, TextField } from '@/components/ui';
import { ApiError, requestOtp } from '@/lib/api';
import { colors, text } from '@/lib/theme';
import { useAuth } from '@/providers/auth-provider';

const CODE_ERRORS: Record<string, string> = {
  otp_expired: 'This code expired. Request a new one.',
  otp_incorrect: 'Wrong code — check the SMS again.',
  otp_attempts_exhausted: 'Too many attempts. Request a new code.',
  otp_phone_mismatch: 'This code belongs to a different number.',
};

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, registerPush } = useAuth();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('+880');
  const [otpId, setOtpId] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sendOtp = async () => {
    setBusy(true);
    setError(null);
    try {
      const challenge = await requestOtp(phone.trim());
      setOtpId(challenge.otpId);
      setStep('code');
      setNotice(`Code sent. It expires in ${Math.round(challenge.expiresInSec / 60)} minutes.`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not send the code. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn({ otpId, code: code.trim() });
      await registerPush();
      router.replace('/');
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(
        (apiError && CODE_ERRORS[apiError.code]) ??
          apiError?.message ??
          'Could not verify the code.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Heading subtitle="নম্বর যাচাই করে ঢুকুন। আমরা কোনো পাসওয়ার্ড সংরক্ষণ করি না।">Phone login</Heading>

      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {step === 'phone' ? (
        <Card>
          <TextField
            label="Mobile number"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder="+8801XXXXXXXXX"
            editable={!busy}
          />
          <Button label="Send code" onPress={() => void sendOtp()} loading={busy} disabled={phone.trim().length < 12} />
          <Text style={[text.caption, styles.hint]}>
            A 6-digit SMS code will be sent. Standard SMS rates may apply.
          </Text>
        </Card>
      ) : (
        <Card>
          <TextField
            label="6-digit code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            autoComplete="sms-otp"
            editable={!busy}
            autoFocus
          />
          <Button
            label="Verify & continue"
            onPress={() => void submitCode()}
            loading={busy}
            disabled={code.trim().length !== 6}
          />
          <Button
            label="Use a different number"
            variant="ghost"
            onPress={() => {
              setStep('phone');
              setCode('');
              setNotice(null);
              setError(null);
            }}
          />
          <Text style={[text.caption, styles.hint]}>
            নতুন ডিভাইসে লগইন করলে অতিরিক্ত নিরাপত্তা যাচাই চাওয়া হতে পারে।
          </Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.ink500, lineHeight: 18 },
});
