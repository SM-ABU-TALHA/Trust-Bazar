import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Badge, Button, Card, Heading, Notice, Screen, SectionTitle, TextField } from '@/components/ui';
import { ApiError, apiData } from '@/lib/api';
import { uploadImage } from '@/lib/media';
import { colors, spacing, text } from '@/lib/theme';

interface KycStatus {
  verified: boolean;
  roles: string[];
  submission: {
    id: string;
    scope: string;
    status: string;
    attempt: number;
    reasonCode: string | null;
    expiresAt: string | null;
    createdAt: string | null;
  } | null;
}

type Shot = { uri: string; size: number } | null;

const CONSENT_VERSION = 'v1';

export default function KycScreen() {
  const [status, setStatus] = useState<KycStatus | null>(null);
  const [front, setFront] = useState<Shot>(null);
  const [back, setBack] = useState<Shot>(null);
  const [selfie, setSelfie] = useState<Shot>(null);
  const [scope, setScope] = useState<'buyer' | 'seller' | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [details, setDetails] = useState({
    sellerName: '',
    phone: '',
    email: '',
    address: '',
    nidNumber: '',
  });

  const nameOk = details.sellerName.trim().length >= 2;
  const phoneOk = /^(?:\+?880|0)1[3-9]\d{8}$/.test(details.phone.replace(/[\s-]/g, ''));
  const emailOk =
    details.email.trim() === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim());
  const addressOk = details.address.trim().length >= 5;
  const nidOk = /^(\d{10}|\d{13})$/.test(details.nidNumber.trim());
  const detailsOk = nameOk && phoneOk && emailOk && addressOk && nidOk;

  const updateDetail = (key: keyof typeof details) => (value: string) =>
    setDetails((current) => ({ ...current, [key]: value }));

  const load = useCallback(async () => {
    try {
      setStatus(await apiData<KycStatus>('/kyc/status'));
    } catch {
      setError('Could not read your verification status.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pickFromLibrary = async (): Promise<Shot> => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: false,
    });
    if (result.canceled) return null;
    const asset = result.assets[0];
    if (!asset) return null;
    return { uri: asset.uri, size: asset.fileSize ?? 0 };
  };

  const takeSelfie = async (): Promise<Shot> => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setError('Camera permission is required for the selfie.');
      return null;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      cameraType: ImagePicker.CameraType.front,
      quality: 0.7,
    });
    if (result.canceled) return null;
    const asset = result.assets[0];
    if (!asset) return null;
    return { uri: asset.uri, size: asset.fileSize ?? 0 };
  };

  const submit = async () => {
    if (!scope || !front || !back) {
      setError('NID front and back are required.');
      return;
    }
    if (scope === 'seller' && !detailsOk) {
      setAttempted(true);
      setError('Please complete the seller details correctly.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setStep('Uploading NID front…');
      const nidFrontMediaId = await uploadImage({ purpose: 'kyc', uri: front.uri, sizeBytes: front.size });
      setStep('Uploading NID back…');
      const nidBackMediaId = await uploadImage({ purpose: 'kyc', uri: back.uri, sizeBytes: back.size });

      if (scope === 'buyer') {
        setStep('Submitting…');
        await apiData('/kyc/buyer', {
          method: 'POST',
          body: { nidFrontMediaId, nidBackMediaId, consentVersion: CONSENT_VERSION },
        });
      } else {
        if (!selfie) {
          setError('A selfie is required for seller verification.');
          setBusy(false);
          setStep(null);
          return;
        }
        setStep('Uploading selfie…');
        const selfieMediaId = await uploadImage({ purpose: 'kyc', uri: selfie.uri, sizeBytes: selfie.size });
        setStep('Submitting…');
        await apiData('/kyc/seller', {
          method: 'POST',
          body: {
            nidFrontMediaId,
            nidBackMediaId,
            selfieMediaId,
            consentVersion: CONSENT_VERSION,
            sellerName: details.sellerName.trim(),
            phone: details.phone.trim(),
            ...(details.email.trim() ? { email: details.email.trim() } : {}),
            address: details.address.trim(),
            nidNumber: details.nidNumber.trim(),
          },
        });
      }

      setDone(true);
      setFront(null);
      setBack(null);
      setSelfie(null);
      setScope(null);
      setAttempted(false);
      setDetails({ sellerName: '', phone: '', email: '', address: '', nidNumber: '' });
      await load();
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(apiError?.message ?? 'Verification could not be submitted.');
    } finally {
      setBusy(false);
      setStep(null);
    }
  };

  const latest = status?.submission ?? null;

  return (
    <Screen>
      <Heading subtitle="NID যাচাই সম্পূর্ণ হলে চ্যাট ও অফার আনলক হয়।">Verification</Heading>

      {error ? <Notice tone="danger">{error}</Notice> : null}
      {done ? <Notice tone="success">Submitted. Review usually completes within 24–48 hours.</Notice> : null}

      <Card>
        <View style={styles.statusRow}>
          <Text style={styles.statusTitle}>Account status</Text>
          {status?.verified ? <Badge label="Verified" tone="success" /> : <Badge label="Not verified" />}
        </View>
        {latest ? (
          <>
            <Text style={text.body}>
              {latest.scope === 'seller' ? 'Seller' : 'Buyer'} request · attempt {latest.attempt}
            </Text>
            <Badge
              label={latest.status}
              tone={
                latest.status === 'approved'
                  ? 'success'
                  : latest.status === 'rejected'
                    ? 'danger'
                    : 'warning'
              }
            />
            {latest.reasonCode ? <Text style={text.caption}>Reason: {latest.reasonCode}</Text> : null}
          </>
        ) : (
          <Text style={text.caption}>No submission yet.</Text>
        )}
      </Card>

      <SectionTitle>Start {scope ?? 'verification'}</SectionTitle>
      <View style={styles.scopeRow}>
        <Button
          label="Buyer NID"
          variant={scope === 'buyer' ? 'primary' : 'secondary'}
          small
          onPress={() => setScope('buyer')}
        />
        <Button
          label="Seller KYC"
          variant={scope === 'seller' ? 'primary' : 'secondary'}
          small
          onPress={() => setScope('seller')}
        />
      </View>

      {scope ? (
        <Card>
          {scope === 'seller' ? (
            <>
              <TextField
                label="Full name"
                value={details.sellerName}
                onChangeText={updateDetail('sellerName')}
                autoCapitalize="words"
                error={attempted && !nameOk ? 'Enter your full name.' : null}
              />
              <TextField
                label="Phone number"
                value={details.phone}
                onChangeText={updateDetail('phone')}
                keyboardType="phone-pad"
                placeholder="01XXXXXXXXX"
                error={attempted && !phoneOk ? 'Enter a valid Bangladeshi mobile number.' : null}
              />
              <TextField
                label="Email (optional)"
                value={details.email}
                onChangeText={updateDetail('email')}
                keyboardType="email-address"
                autoCapitalize="none"
                error={attempted && !emailOk ? 'Enter a valid email address.' : null}
              />
              <TextField
                label="NID number"
                value={details.nidNumber}
                onChangeText={updateDetail('nidNumber')}
                keyboardType="number-pad"
                error={attempted && !nidOk ? 'NID must be 10 or 13 digits.' : null}
              />
              <TextField
                label="Address"
                value={details.address}
                onChangeText={updateDetail('address')}
                multiline
                error={attempted && !addressOk ? 'Enter your address.' : null}
              />
            </>
          ) : null}
          <UploadRow
            label="NID front"
            value={front ? 'Attached' : 'Not attached'}
            onPress={async () => setFront(await pickFromLibrary())}
            disabled={busy}
          />
          <UploadRow
            label="NID back"
            value={back ? 'Attached' : 'Not attached'}
            onPress={async () => setBack(await pickFromLibrary())}
            disabled={busy}
          />
          {scope === 'seller' ? (
            <UploadRow
              label="Selfie (camera)"
              value={selfie ? 'Attached' : 'Not attached'}
              onPress={async () => setSelfie(await takeSelfie())}
              disabled={busy}
            />
          ) : null}
          <Text style={text.caption}>
            ছবি শুধু যাচাইয়ের জন্য সংরক্ষিত হয়, অন্য কেউ দেখতে পায় না। Liveness check is handled by the
            vendor hand-off; this build submits the NID + selfie only.
          </Text>
          <Button label="Submit verification" onPress={() => void submit()} loading={busy} />
          {step ? <Text style={text.caption}>{step}</Text> : null}
        </Card>
      ) : null}
    </Screen>
  );
}

function UploadRow(props: {
  label: string;
  value: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <View style={styles.uploadRow}>
      <View>
        <Text style={styles.uploadLabel}>{props.label}</Text>
        <Text style={text.caption}>{props.value}</Text>
      </View>
      <Button label={props.value === 'Attached' ? 'Replace' : 'Choose'} small variant="secondary" onPress={props.onPress} disabled={props.disabled} />
    </View>
  );
}

const styles = StyleSheet.create({
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusTitle: { fontSize: 16, fontWeight: '600', color: colors.ink800 },
  scopeRow: { flexDirection: 'row', gap: spacing.sm },
  uploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  uploadLabel: { fontSize: 14, fontWeight: '600', color: colors.ink700 },
});
