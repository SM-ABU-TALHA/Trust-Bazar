'use client';

import { useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api-client';
import { useAuth } from '@/components/auth/auth-provider';
import { cn } from '@/lib/cn';

interface FavoriteToggleProps {
  listingId: string;
  initialFavorited?: boolean;
  className?: string;
}

export function FavoriteToggle({ listingId, initialFavorited = false, className }: FavoriteToggleProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [favorited, setFavorited] = useState(initialFavorited);
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <button
        type="button"
        aria-label="Favorite"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          router.push('/login');
        }}
        className={cn(
          'flex h-9 w-9 items-center justify-center rounded-full bg-surface/80 text-ink-500 hover:text-danger-600',
          className,
        )}
      >
        <HeartIcon filled={false} />
      </button>
    );
  }

  const toggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    const next = !favorited;
    setFavorited(next);
    try {
      await apiFetch(`/listings/${encodeURIComponent(listingId)}/favorite`, {
        method: next ? 'POST' : 'DELETE',
      });
    } catch (err) {
      setFavorited(!next);
      // surface error silently — state reverted
      void err;
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={favorited}
      aria-label="Favorite"
      disabled={busy}
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-full bg-surface/80 transition-colors',
        favorited ? 'text-danger-600' : 'text-ink-500 hover:text-danger-600',
        className,
      )}
    >
      <HeartIcon filled={favorited} />
    </button>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}
