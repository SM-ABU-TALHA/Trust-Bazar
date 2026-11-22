import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { ListingForm, type ListingFormResult } from '@/components/listing-form';
import { Heading, Loading, Notice, Screen } from '@/components/ui';
import { ApiError, apiData } from '@/lib/api';
import type { ListingDetail, SellerListing } from '@/lib/types';

export default function EditListingScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [version, setVersion] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiData<ListingDetail>(`/listings/${id}`, { auth: false }),
      apiData<SellerListing[]>('/me/listings?limit=100'),
    ])
      .then(([detail, mine]) => {
        if (!active) return;
        setListing(detail);
        setVersion(mine.find((item) => item.id === id)?.version ?? null);
      })
      .catch(() => {
        if (active) setLoadError('Listing could not be loaded for editing.');
      });
    return () => {
      active = false;
    };
  }, [id]);

  const submit = async (payload: ListingFormResult) => {
    if (version === null) {
      setError('Listing version is unavailable — pull to refresh the dashboard.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiData(`/listings/${id}`, {
        method: 'PATCH',
        body: {
          version,
          title: payload.title,
          description: payload.description,
          price: payload.price,
          condition: payload.condition,
          categoryId: payload.categoryId,
          district: payload.district,
          geo: payload.geo,
          ...(payload.mediaIds.length > 0 ? { mediaIds: payload.mediaIds } : {}),
        },
      });
      router.back();
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError(
        apiError?.code === 'version_conflict'
          ? 'This listing changed elsewhere. Reopen it to get the latest version.'
          : apiError?.message ?? 'Listing could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (loadError) {
    return (
      <Screen>
        <Notice tone="danger">{loadError}</Notice>
      </Screen>
    );
  }

  if (!listing) {
    return (
      <Screen>
        <Loading label="Loading listing…" />
      </Screen>
    );
  }

  return (
    <Screen>
      <Heading subtitle="পরিবর্তন সংরক্ষণ করলে মডারেশন আবার চালু হতে পারে।">Edit listing</Heading>
      <ListingForm
        initial={{
          title: listing.title,
          description: listing.description,
          price: listing.price,
          condition: listing.condition,
          categoryId: listing.categoryId,
          district: listing.district ?? 'Dhaka',
        }}
        submitLabel="Save changes"
        requireMedia={false}
        busy={busy}
        error={error}
        onSubmit={(payload) => void submit(payload)}
      />
    </Screen>
  );
}
