import { useRouter } from 'expo-router';
import { useState } from 'react';

import { ListingForm, type ListingFormResult } from '@/components/listing-form';
import { Heading, Screen } from '@/components/ui';
import { ApiError, apiData } from '@/lib/api';

export default function NewListingScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (payload: ListingFormResult) => {
    setBusy(true);
    setError(null);
    try {
      const created = await apiData<{ id: string }>('/listings', { method: 'POST', body: payload });
      router.replace(`/seller/${created.id}`);
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(apiError?.message ?? 'Listing could not be created.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Heading subtitle="ছবি, দাম ও অবস্থা ঠিকভাবে দিন — ক্রেতা সহজে খুঁজে পাবে।">Create listing</Heading>
      <ListingForm
        submitLabel="Publish listing"
        requireMedia
        busy={busy}
        error={error}
        onSubmit={(payload) => void submit(payload)}
      />
    </Screen>
  );
}
