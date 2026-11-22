'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiException, apiFetch } from '@/lib/api-client';
import { authStore } from '@/lib/auth-store';
import type { User } from '@/lib/types';
import { useAuth } from '@/components/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';

const PHONE_RE = /^(?:\+8801[3-9]\d{8}|01[3-9]\d{8})$/;
const OTP_RE = /^\d{6}$/;

export function PhoneChangeForm({ phone }: { phone: string }) {
  const t = useTranslations('account');
  const ta = useTranslations('auth');
  const { push } = useToast();
  const { login } = useAuth();
  const [newPhone, setNewPhone] = useState('');
  const [currentOtpId, setCurrentOtpId] = useState<string | null>(null);
  const [newOtpId, setNewOtpId] = useState<string | null>(null);
  const [currentCode, setCurrentCode] = useState('');
  const [newCode, setNewCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function requestCodes(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const normalized = newPhone.trim();
    if (!PHONE_RE.test(normalized)) {
      setError(ta('phoneError'));
      return;
    }
    if (normalized === phone) {
      setError(t('changePhoneSame'));
      return;
    }

    setLoading(true);
    try {
      const current = await apiFetch<{ otpId: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
        auth: false,
      });
      const incoming = await apiFetch<{ otpId: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone: normalized }),
        auth: false,
      });
      setNewPhone(normalized);
      setCurrentOtpId(current.otpId);
      setNewOtpId(incoming.otpId);
    } catch (requestError) {
      setError(requestError instanceof ApiException ? requestError.error.message : ta('codeError'));
    } finally {
      setLoading(false);
    }
  }

  async function changePhone(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!currentOtpId || !newOtpId || !OTP_RE.test(currentCode) || !OTP_RE.test(newCode)) {
      setError(ta('codeError'));
      return;
    }

    setLoading(true);
    try {
      await apiFetch('/account/phone/change', {
        method: 'POST',
        body: JSON.stringify({
          newPhone,
          otpId: newOtpId,
          code: newCode,
          currentOtpId,
          currentCode,
        }),
      });
      const updated = await apiFetch<User>('/me');
      login(authStore.getToken() ?? '', updated);
      setCurrentOtpId(null);
      setNewOtpId(null);
      setCurrentCode('');
      setNewCode('');
      setNewPhone('');
      push({ variant: 'success', title: t('changePhoneSuccess') });
    } catch (changeError) {
      setError(changeError instanceof ApiException ? changeError.error.message : ta('codeError'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">{t('changePhone')}</h3>
        <p className="text-sm text-ink-600">{t('changePhoneBody')}</p>
      </div>

      {currentOtpId && newOtpId ? (
        <form onSubmit={changePhone} className="space-y-4">
          <Input
            label={t('changePhoneCurrent')}
            value={currentCode}
            onChange={(event) => setCurrentCode(event.target.value)}
            inputMode="numeric"
            maxLength={6}
            autoFocus
          />
          <Input
            label={t('changePhoneNewCode')}
            value={newCode}
            onChange={(event) => setNewCode(event.target.value)}
            inputMode="numeric"
            maxLength={6}
          />
          {error ? <p role="alert" className="text-sm text-danger-600">{error}</p> : null}
          <div className="flex gap-2">
            <Button type="submit" loading={loading}>{t('changePhoneSubmit')}</Button>
            <Button
              type="button"
              variant="ghost"
              disabled={loading}
              onClick={() => {
                setCurrentOtpId(null);
                setNewOtpId(null);
                setCurrentCode('');
                setNewCode('');
                setError(null);
              }}
            >
              {t('changePhoneBack')}
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={requestCodes} className="space-y-4">
          <Input
            label={t('changePhoneNew')}
            value={newPhone}
            onChange={(event) => setNewPhone(event.target.value)}
            placeholder={ta('phonePlaceholder')}
            inputMode="tel"
            autoComplete="tel"
            error={error ?? undefined}
          />
          <Button type="submit" loading={loading}>{t('changePhoneSendCodes')}</Button>
        </form>
      )}
    </section>
  );
}
