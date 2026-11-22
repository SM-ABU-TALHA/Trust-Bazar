'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiException } from '@/lib/api-client';
import { useAuth } from '@/components/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import type { MediaSignItem } from '@/lib/types';

const MAX_BYTES = 12 * 1024 * 1024; // 12 MB
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const CONSENT_VERSION = 'v1';

type SideStatus = 'idle' | 'uploading' | 'done' | 'error';

interface SideState {
  file: File | null;
  previewUrl: string | null;
  mediaId: string | null;
  status: SideStatus;
  progress: number;
  error: string | null;
}

const EMPTY_SIDE: SideState = {
  file: null,
  previewUrl: null,
  mediaId: null,
  status: 'idle',
  progress: 0,
  error: null,
};

type KycStatus = 'idle' | 'submitting' | 'pending' | 'approved' | 'rejected';

function isImageValid(file: File): boolean {
  return ALLOWED_TYPES.includes(file.type) && file.size <= MAX_BYTES;
}

function contentTypeOf(file: File): string {
  return file.type || 'image/jpeg';
}

export function BuyerKycForm() {
  const t = useTranslations('kyc');
  const { user } = useAuth();
  const { push } = useToast();

  const [front, setFront] = useState<SideState>(EMPTY_SIDE);
  const [back, setBack] = useState<SideState>(EMPTY_SIDE);
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<KycStatus>('idle');
  const [rejectReason, setRejectReason] = useState<string | null>(null);
  const pollRef = useRef<number | null>(null);

  const buyerStatus = user?.kyc?.buyer?.status;
  useEffect(() => {
    if (buyerStatus === 'approved') setStatus('approved');
    else if (buyerStatus === 'rejected') setStatus('rejected');
    else if (buyerStatus === 'pending' || buyerStatus === 'submitted') setStatus('pending');
  }, [buyerStatus]);

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      if (front.previewUrl) URL.revokeObjectURL(front.previewUrl);
      if (back.previewUrl) URL.revokeObjectURL(back.previewUrl);
    };
  }, []);

  const stopPolling = () => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const pollStatus = useCallback(() => {
    stopPolling();
    pollRef.current = window.setInterval(async () => {
      try {
        const res = await apiFetch<{ buyer: { status: string; reason?: string | null } }>(
          '/kyc/status',
        );
        const s = res.buyer?.status;
        if (s === 'approved') {
          setStatus('approved');
          stopPolling();
        } else if (s === 'rejected') {
          setStatus('rejected');
          setRejectReason(res.buyer?.reason ?? null);
          stopPolling();
        }
      } catch {
        /* keep polling */
      }
    }, 5000);
  }, []);

  const uploadSide = useCallback(
    async (which: 'front' | 'back', file: File) => {
      const setState = which === 'front' ? setFront : setBack;
      setState((prev) => ({ ...prev, status: 'uploading', progress: 0, error: null }));

      let previewUrl: string | null = null;
      try {
        const sign = await apiFetch<{ uploads: MediaSignItem[] }>('/media/sign', {
          method: 'POST',
          body: JSON.stringify({
            purpose: 'kyc',
            contentType: contentTypeOf(file),
            sizeBytes: file.size,
            count: 2,
          }),
        });
        const item = sign.uploads[0];
        if (!item) throw new Error('no signed upload');

        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('PUT', item.uploadUrl, true);
          xhr.setRequestHeader('Content-Type', contentTypeOf(file));
          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
              const pct = Math.round((e.loaded / e.total) * 100);
              setState((prev) => ({ ...prev, progress: pct }));
            }
          };
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) resolve();
            else reject(new Error(`upload failed ${xhr.status}`));
          };
          xhr.onerror = () => reject(new Error('network error'));
          xhr.send(file);
        });

        const completed = await apiFetch<{ id: string; status: string }>(
          `/media/${encodeURIComponent(item.mediaId)}/complete`,
          { method: 'POST' },
        );

        if (completed.status !== 'clean') throw new Error('media_not_clean');

        previewUrl = URL.createObjectURL(file);
        setState({
          file,
          previewUrl,
          mediaId: completed.id,
          status: 'done',
          progress: 100,
          error: null,
        });
      } catch (err) {
        const msg =
          err instanceof ApiException ? err.error.message : t('imageError');
        setState((prev) => ({
          ...prev,
          status: 'error',
          error: msg,
          progress: 0,
        }));
      }
    },
    [t],
  );

  const onPick = (which: 'front' | 'back') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isImageValid(file)) {
      const setState = which === 'front' ? setFront : setBack;
      setState({ ...EMPTY_SIDE, error: t('imageError') });
      return;
    }
    void uploadSide(which, file);
  };

  const resetSide = (which: 'front' | 'back') => {
    const setState = which === 'front' ? setFront : setBack;
    setState((prev) => {
      if (prev.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return EMPTY_SIDE;
    });
  };

  const canSubmit =
    front.status === 'done' &&
    back.status === 'done' &&
    !!front.mediaId &&
    !!back.mediaId &&
    consent &&
    status !== 'submitting' &&
    status !== 'pending' &&
    status !== 'approved';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !front.mediaId || !back.mediaId) return;
    setStatus('submitting');
    setRejectReason(null);
    try {
      await apiFetch('/kyc/buyer', {
        method: 'POST',
        body: JSON.stringify({
          nidFrontMediaId: front.mediaId,
          nidBackMediaId: back.mediaId,
          consentVersion: CONSENT_VERSION,
        }),
      });
      setStatus('pending');
      pollStatus();
    } catch (err) {
      const msg = err instanceof ApiException ? err.error.message : t('imageError');
      setStatus('idle');
      push({ variant: 'error', title: msg });
    }
  };

  if (status === 'approved') {
    return (
      <Card className="space-y-3 p-6">
        <h1 className="text-xl font-semibold">{t('buyerTitle')}</h1>
        <p className="text-sm text-success-700">{t('statusApproved')}</p>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{t('buyerTitle')}</h1>
        <p className="text-sm text-ink-600">{t('buyerBody')}</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <SideField
          label={t('frontLabel')}
          state={front}
          onPick={onPick('front')}
          onRetry={() => front.file && uploadSide('front', front.file)}
          onRemove={() => resetSide('front')}
        />
        <SideField
          label={t('backLabel')}
          state={back}
          onPick={onPick('back')}
          onRetry={() => back.file && uploadSide('back', back.file)}
          onRemove={() => resetSide('back')}
        />
      </div>

      <p className="text-xs text-ink-500">{t('uploadHint')}</p>

      <label className="flex items-start gap-2 text-sm text-ink-700">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5"
        />
        <span>{t('consent')}</span>
      </label>

      <Button type="submit" disabled={!canSubmit} loading={status === 'submitting'}>
        {status === 'submitting' ? t('submitting') : t('submit')}
      </Button>

      {status === 'pending' ? (
        <p role="status" className="text-sm text-accent-700">
          {t('statusPending')}
        </p>
      ) : null}
      {status === 'rejected' ? (
        <p role="alert" className="text-sm text-danger-700">
          {t('statusRejected', { reason: rejectReason ?? '-' })}
        </p>
      ) : null}
    </form>
  );
}

interface SideFieldProps {
  label: string;
  state: SideState;
  onPick: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRetry: () => void;
  onRemove: () => void;
}

function SideField({ label, state, onPick, onRetry, onRemove }: SideFieldProps) {
  const t = useTranslations('kyc');
  const inputId = label.replace(/\s+/g, '-').toLowerCase();

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-sm font-medium text-ink-700">
        {label}
      </label>
      <label
        htmlFor={inputId}
        className="relative flex aspect-[4/3] cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed border-ink-300 bg-surface-muted hover:border-brand-400"
      >
        {state.previewUrl ? (
          <img src={state.previewUrl} alt={label} className="h-full w-full object-cover" />
        ) : (
          <span className="text-sm text-ink-400">{label}</span>
        )}
        {state.status === 'uploading' ? (
          <div className="absolute inset-x-0 bottom-0 bg-ink-900/60 px-3 py-1 text-xs text-white">
            {t('uploading')} {state.progress}%
          </div>
        ) : null}
      </label>
      <input id={inputId} type="file" accept="image/jpeg,image/png" onChange={onPick} className="hidden" />

      {state.status === 'error' ? (
        <p className="text-xs font-medium text-danger-600">{state.error ?? t('imageError')}</p>
      ) : null}

      <div className="flex gap-2">
        {state.status === 'error' ? (
          <Button type="button" size="sm" variant="secondary" onClick={onRetry}>
            {t('retry')}
          </Button>
        ) : null}
        {state.status === 'done' ? (
          <Button type="button" size="sm" variant="ghost" onClick={onRemove}>
            {t('remove')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
