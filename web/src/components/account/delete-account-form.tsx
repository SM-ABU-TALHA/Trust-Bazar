'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api-client';
import type { ApiException } from '@/lib/api-client';
import { useAuth } from '@/components/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';

const OTP_RE = /^\d{6}$/;
const RESEND_SECONDS = 60;

export function DeleteAccountForm({ phone }: { phone: string }) {
  const t = useTranslations('account');
  const terr = useTranslations('error');
  const { push } = useToast();
  const { logout } = useAuth();
  const router = useRouter();

  const [otpId, setOtpId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [confirmed, setConfirmed] = useState(false);

  const startTimer = () => {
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
  };

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ otpId: string; expiresAt: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setOtpId(res.otpId);
      startTimer();
    } catch (err) {
      const e2 = err as ApiException;
      if (e2.error.status === 429) push({ variant: 'error', title: terr('rateLimited') });
      else setError(e2.error.message);
    } finally {
      setLoading(false);
    }
  };

  const submitDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!otpId || !OTP_RE.test(code)) {
      setError(terr('field.invalid'));
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/me/delete', {
        method: 'POST',
        body: JSON.stringify({ otpId, code }),
      });
      setConfirmed(true);
      // Cancel flow (skipped per spec): cancellation happens via SMS OTP sent on
      // POST /me/delete/cancel — no UI here, mention in app copy/help centre.
      await logout();
      router.replace('/');
    } catch (err) {
      const e2 = err as ApiException;
      if (e2.error.code === 'otp_invalid') setError(terr('field.invalid'));
      else if (e2.error.status === 429) push({ variant: 'error', title: terr('rateLimited') });
      else setError(e2.error.message);
    } finally {
      setLoading(false);
    }
  };

  if (confirmed) {
    return (
      <Card className="space-y-2 p-6 text-center">
        <h1 className="text-xl font-semibold text-danger-700">{t('deleteTitle')}</h1>
        <p className="text-sm text-ink-600">{t('deleteBody')}</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-danger-700">{t('deleteTitle')}</h1>
        <p className="text-sm text-ink-600">{t('deleteBody')}</p>
      </header>

      <Card className="space-y-4 p-6">
        {otpId ? (
          <form onSubmit={submitDelete} className="space-y-4">
            <Input
              label={t('changePhoneCurrent')}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              maxLength={6}
              autoFocus
              error={error ?? undefined}
            />
            <div className="flex items-center justify-between">
              {resendIn > 0 ? (
                <span className="text-xs text-ink-500">{resendIn}s</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOtpId(null);
                    setCode('');
                  }}
                  className="text-xs text-brand-700 underline"
                >
                  {t('changePhone')}
                </button>
              )}
              <Button type="submit" variant="danger" loading={loading}>
                {t('deleteCta')}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={requestOtp} className="space-y-4">
            <p className="text-sm text-ink-600">
              {t('deleteBody')}
            </p>
            {error ? <p className="text-sm text-danger-600">{error}</p> : null}
            <Button type="submit" variant="danger" loading={loading}>
              {t('deleteCta')}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
