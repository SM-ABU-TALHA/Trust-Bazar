'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { useSearchParams } from 'next/navigation';
import { apiFetch } from '@/lib/api-client';
import type { ApiException } from '@/lib/api-client';
import { authStore } from '@/lib/auth-store';
import { useAuth } from '@/components/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import type { User } from '@/lib/types';

const PHONE_RE = /^(?:\+8801[3-9]\d{8}|01[3-9]\d{8})$/;
const OTP_RE = /^\d{6}$/;
const RESEND_SECONDS = 60;

export function LoginForm() {
  const t = useTranslations('auth');
  const { login } = useAuth();
  const router = useRouter();
  const search = useSearchParams();
  const { push } = useToast();

  const [phone, setPhone] = useState('');
  const [otpId, setOtpId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  const requestedNext = search.get('next') ?? '/';
  const next =
    requestedNext.startsWith('/') && !requestedNext.startsWith('//') && !requestedNext.includes('\\')
      ? requestedNext
      : '/';

  function startTimer() {
    setResendIn(RESEND_SECONDS);
    const id = window.setInterval(() => {
      setResendIn((s) => {
        if (s <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  async function requestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!PHONE_RE.test(phone.trim())) {
      setError(t('phoneError'));
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ otpId: string; expiresAt: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim() }),
        auth: false,
      });
      setOtpId(res.otpId);
      startTimer();
    } catch (err) {
      const e = err as ApiException;
      if (e.error.status === 429) push({ variant: 'error', title: t('rateLimited') });
      else setError(e.error.message);
    } finally {
      setLoading(false);
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!otpId || !OTP_RE.test(code)) {
      setError(t('codeError'));
      return;
    }
    setLoading(true);
    try {
      const deviceFp =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `web-${Date.now()}`;
      const res = await apiFetch<{ accessToken: string }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ otpId, code, deviceFp, platform: 'web' }),
        auth: false,
        credentials: 'include',
      });
      // OTP verify returns only an auth summary; hydrate the full profile
      // before publishing the user to components that read `profile`/`phone`.
      authStore.setToken(res.accessToken);
      const me = await apiFetch<User>('/me');
      login(res.accessToken, me);
      push({ variant: 'success', title: t('loggedOut') });
      router.replace(next);
    } catch (err) {
      const e = err as ApiException;
      if (e.error.code === 'otp_not_found') setError(t('otpNotFound'));
      else if (e.error.code === 'otp_invalid') setError(t('invalidOtp'));
      else if (e.error.status === 429) push({ variant: 'error', title: t('rateLimited') });
      else setError(e.error.message);
    } finally {
      setLoading(false);
    }
  }

  if (otpId) {
    return (
      <form onSubmit={verifyOtp} className="space-y-4">
        <h2 className="text-xl font-semibold">{t('verifyTitle')}</h2>
        <p className="text-sm text-ink-600">{t('verifySubtitle', { phone, seconds: RESEND_SECONDS })}</p>
        <Input
          label={t('codeLabel')}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={t('codePlaceholder')}
          inputMode="numeric"
          maxLength={6}
          autoFocus
          error={error ?? undefined}
        />
        <div className="flex items-center justify-between">
          {resendIn > 0 ? (
            <span className="text-xs text-ink-500">{t('resendIn', { seconds: resendIn })}</span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setOtpId(null);
                setCode('');
              }}
              className="text-xs text-brand-700 underline"
            >
              {t('resend')}
            </button>
          )}
          <Button type="submit" disabled={loading}>
            {loading ? t('verifying') : t('verify')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={requestOtp} className="space-y-4">
      <h2 className="text-xl font-semibold">{t('requestTitle')}</h2>
      <p className="text-sm text-ink-600">{t('requestSubtitle')}</p>
      <Input
        label={t('phoneLabel')}
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder={t('phonePlaceholder')}
        inputMode="tel"
        autoComplete="tel"
        hint={t('phoneHint')}
        error={error ?? undefined}
      />
      <Button type="submit" disabled={loading} className="w-full">
        {loading ? t('sending') : t('sendOtp')}
      </Button>
    </form>
  );
}
