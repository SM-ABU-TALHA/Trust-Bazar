'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiException } from '@/lib/api-client';
import { authStore } from '@/lib/auth-store';
import { Link } from '@/i18n/navigation';
import { useAuth } from '@/components/auth/auth-provider';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import type { MediaSignItem, User } from '@/lib/types';

const MAX_BYTES = 12 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const CONSENT_VERSION = 'v1';

type ImageKind = 'front' | 'back' | 'selfie';
type ImageStatus = 'idle' | 'uploading' | 'done' | 'error';
type SellerStatus = 'idle' | 'submitting' | 'pending' | 'approved' | 'rejected';

interface ImageState {
  file: File | null;
  previewUrl: string | null;
  mediaId: string | null;
  status: ImageStatus;
  progress: number;
  error: string | null;
}

interface SellerStatusResponse {
  roles: string[];
  submission: {
    id: string;
    scope: 'buyer' | 'seller';
    status: 'pending' | 'pending-vendor' | 'approved' | 'rejected';
    reasonCode?: string | null;
  } | null;
}

const EMPTY_IMAGE: ImageState = {
  file: null,
  previewUrl: null,
  mediaId: null,
  status: 'idle',
  progress: 0,
  error: null,
};

export function SellerKycForm() {
  const t = useTranslations('kyc');
  const tRoot = useTranslations();
  const router = useRouter();
  const { login } = useAuth();
  const { push } = useToast();
  const [images, setImages] = useState<Record<ImageKind, ImageState>>({
    front: EMPTY_IMAGE,
    back: EMPTY_IMAGE,
    selfie: EMPTY_IMAGE,
  });
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<SellerStatus>('idle');
  const [rejectReason, setRejectReason] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const previewsRef = useRef<Record<ImageKind, string | null>>({
    front: null,
    back: null,
    selfie: null,
  });
  const approvalStartedRef = useRef(false);

  const updateImage = useCallback(
    (kind: ImageKind, next: ImageState | ((current: ImageState) => ImageState)) => {
      setImages((current) => ({
        ...current,
        [kind]: typeof next === 'function' ? next(current[kind]) : next,
      }));
    },
    [],
  );

  const clearPreview = useCallback((kind: ImageKind) => {
    const current = previewsRef.current[kind];
    if (current) URL.revokeObjectURL(current);
    previewsRef.current[kind] = null;
  }, []);

  useEffect(() => {
    const previews = previewsRef.current;
    return () => {
      Object.values(previews).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, []);

  const handleApproved = useCallback(async () => {
    setStatus('approved');
    setSessionReady(false);
    setApprovalError(null);
    try {
      const refreshed = await apiFetch<{ accessToken: string }>('/auth/refresh', {
        method: 'POST',
        auth: false,
        credentials: 'include',
      });
      authStore.setToken(refreshed.accessToken);
      const me = await apiFetch<User>('/me');
      login(refreshed.accessToken, me);
      setSessionReady(true);
      router.refresh();
    } catch (error) {
      setApprovalError(
        error instanceof ApiException ? error.error.message : t('sessionRefreshError'),
      );
    }
  }, [login, router, t]);

  const fetchStatus = useCallback(async () => {
    const res = await apiFetch<SellerStatusResponse>('/kyc/status');
    const submission = res.submission?.scope === 'seller' ? res.submission : null;

    if (res.roles.includes('seller')) {
      setStatus('approved');
      setSessionReady(true);
    } else if (submission?.status === 'approved') {
      if (!approvalStartedRef.current) {
        approvalStartedRef.current = true;
        await handleApproved();
      }
    } else if (submission?.status === 'pending' || submission?.status === 'pending-vendor') {
      setStatus('pending');
    } else if (submission?.status === 'rejected') {
      setStatus('rejected');
      setRejectReason(submission.reasonCode ?? null);
    } else {
      setStatus('idle');
    }
  }, [handleApproved]);

  useEffect(() => {
    void fetchStatus().catch(() => undefined);
  }, [fetchStatus]);

  useEffect(() => {
    if (status !== 'pending') return;
    const timer = window.setInterval(() => {
      void fetchStatus().catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [fetchStatus, status]);

  const uploadImage = useCallback(
    async (kind: ImageKind, file: File) => {
      clearPreview(kind);
      updateImage(kind, {
        file,
        previewUrl: null,
        mediaId: null,
        status: 'uploading',
        progress: 0,
        error: null,
      });

      try {
        const contentType = file.type || 'image/jpeg';
        const sign = await apiFetch<{ uploads: MediaSignItem[] }>('/media/sign', {
          method: 'POST',
          body: JSON.stringify({
            purpose: 'kyc',
            contentType,
            sizeBytes: file.size,
            count: 1,
          }),
        });
        const item = sign.uploads[0];
        if (!item) throw new Error('no signed upload');

        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('PUT', item.uploadUrl, true);
          xhr.setRequestHeader('Content-Type', contentType);
          xhr.upload.onprogress = (event) => {
            if (!event.lengthComputable) return;
            const progress = Math.round((event.loaded / event.total) * 100);
            updateImage(kind, (current) => ({ ...current, progress }));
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

        clearPreview(kind);
        const previewUrl = URL.createObjectURL(file);
        previewsRef.current[kind] = previewUrl;
        updateImage(kind, {
          file,
          previewUrl,
          mediaId: completed.id,
          status: 'done',
          progress: 100,
          error: null,
        });
      } catch (error) {
        updateImage(kind, (current) => ({
          ...current,
          status: 'error',
          error: error instanceof ApiException ? error.error.message : t('imageError'),
          progress: 0,
        }));
      }
    },
    [clearPreview, t, updateImage],
  );

  const onPick = (kind: ImageKind) => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type) || file.size > MAX_BYTES) {
      clearPreview(kind);
      previewsRef.current[kind] = null;
      updateImage(kind, { ...EMPTY_IMAGE, status: 'error', error: t('imageError') });
      return;
    }
    void uploadImage(kind, file);
  };

  const removeImage = (kind: ImageKind) => {
    clearPreview(kind);
    updateImage(kind, EMPTY_IMAGE);
  };

  const allMediaIds = [images.front.mediaId, images.back.mediaId, images.selfie.mediaId];
  const canSubmit =
    images.front.status === 'done' &&
    images.back.status === 'done' &&
    images.selfie.status === 'done' &&
    allMediaIds.every(Boolean) &&
    consent &&
    status !== 'submitting' &&
    status !== 'pending' &&
    status !== 'approved';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const [nidFrontMediaId, nidBackMediaId, selfieMediaId] = allMediaIds;
    if (!canSubmit || !nidFrontMediaId || !nidBackMediaId || !selfieMediaId) return;

    setStatus('submitting');
    setRejectReason(null);
    try {
      await apiFetch('/kyc/seller', {
        method: 'POST',
        body: JSON.stringify({
          nidFrontMediaId,
          nidBackMediaId,
          selfieMediaId,
          consentVersion: CONSENT_VERSION,
        }),
      });
      setStatus('pending');
    } catch (error) {
      setStatus('idle');
      push({
        variant: 'error',
        title: error instanceof ApiException ? error.error.message : t('imageError'),
      });
    }
  };

  if (status === 'approved') {
    return (
      <Card className="space-y-3 p-6">
        <h1 className="text-xl font-semibold">{t('sellerTitle')}</h1>
        <p className="text-sm text-success-700">{t('sellerStatusApproved')}</p>
        {!sessionReady && !approvalError ? (
          <p className="text-sm text-ink-500">{tRoot('common.loading')}</p>
        ) : null}
        {sessionReady ? (
          <div>
            <Link href="/seller" className={buttonClass()}>
              {tRoot('seller.dashboardTitle')}
            </Link>
          </div>
        ) : null}
        {approvalError ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-danger-700">
              {approvalError}
            </p>
            <Button type="button" variant="secondary" onClick={() => void handleApproved()}>
              {t('sessionRefreshRetry')}
            </Button>
          </div>
        ) : null}
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{t('sellerTitle')}</h1>
        <p className="text-sm text-ink-600">{t('sellerBody')}</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        {(['front', 'back', 'selfie'] as const).map((kind) => (
          <ImageField
            key={kind}
            id={`seller-kyc-${kind}`}
            label={t(kind === 'selfie' ? 'selfieLabel' : kind === 'front' ? 'frontLabel' : 'backLabel')}
            state={images[kind]}
            onPick={onPick(kind)}
            onRetry={() => {
              const file = images[kind].file;
              if (file) void uploadImage(kind, file);
            }}
            onRemove={() => removeImage(kind)}
          />
        ))}
      </div>

      <p className="text-xs text-ink-500">{t('uploadHint')}</p>

      <label className="flex items-start gap-2 text-sm text-ink-700">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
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

interface ImageFieldProps {
  id: string;
  label: string;
  state: ImageState;
  onPick: (event: ChangeEvent<HTMLInputElement>) => void;
  onRetry: () => void;
  onRemove: () => void;
}

function ImageField({ id, label, state, onPick, onRetry, onRemove }: ImageFieldProps) {
  const t = useTranslations('kyc');
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-ink-700">
        {label}
      </label>
      <label
        htmlFor={id}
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
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png"
        onChange={onPick}
        disabled={state.status === 'uploading'}
        className="hidden"
      />
      {state.status === 'error' ? (
        <p role="alert" className="text-xs font-medium text-danger-600">
          {state.error ?? t('imageError')}
        </p>
      ) : null}
      <div className="flex gap-2">
        {state.status === 'error' && state.file ? (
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
