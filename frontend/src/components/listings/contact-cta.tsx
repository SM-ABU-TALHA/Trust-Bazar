'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { buttonClass } from '@/components/ui/button';
import { useAuth } from '@/components/auth/auth-provider';
import { apiFetch, ApiException } from '@/lib/api-client';

/** Guests never see the seller's phone number (PRD §2.1). */
export function ContactCta({ listingId, sellerId }: { listingId: string; sellerId: string }) {
  const t = useTranslations();
  const router = useRouter();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The seller cannot chat with their own listing.
  if (user && user.id === sellerId) return null;

  const verifiedBuyer = Boolean(user?.roles.includes('verifiedBuyer'));

  async function startChat() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ threadId: string }>('/chat/threads', {
        method: 'POST',
        body: JSON.stringify({ listingId }),
      });
      router.push(`/chat/${result.threadId}`);
    } catch (err) {
      setError(err instanceof ApiException ? err.error.message : t('listing.chatError'));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-4">
      <div>
        <h2 className="text-base text-brand-900">{t('listing.contactTitle')}</h2>
        <p className="mt-1 text-sm text-brand-900/80">{t('listing.contactBody')}</p>
      </div>

      {!user ? (
        <Link
          href={`/login?next=${encodeURIComponent(`/listings/${listingId}`)}`}
          className={buttonClass({ fullWidth: true })}
        >
          {t('listing.contactCta')}
        </Link>
      ) : !verifiedBuyer ? (
        <Link href="/verify/nid" className={buttonClass({ fullWidth: true })}>
          {t('listing.verifyToChat')}
        </Link>
      ) : (
        <button
          type="button"
          onClick={startChat}
          disabled={busy}
          className={buttonClass({ fullWidth: true })}
        >
          {busy ? t('listing.chatStarting') : t('listing.chatCta')}
        </button>
      )}

      {error ? (
        <p role="alert" className="text-xs text-danger-700">
          {error}
        </p>
      ) : null}

      <p className="text-xs text-ink-600">{t('listing.contactNote')}</p>
    </div>
  );
}
