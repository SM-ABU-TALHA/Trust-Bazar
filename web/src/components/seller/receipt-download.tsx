'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { authStore } from '@/lib/auth-store';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1'
).replace(/\/$/, '');

async function refreshToken(): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: { accessToken?: string } };
    const token = body.data?.accessToken ?? null;
    if (token) authStore.setToken(token);
    return token;
  } catch {
    return null;
  }
}

export function ReceiptDownload({ paymentId }: { paymentId: string }) {
  const t = useTranslations('seller');
  const { push } = useToast();
  const [loading, setLoading] = useState(false);

  async function download() {
    setLoading(true);
    try {
      let token = authStore.getToken();
      if (!token) token = await refreshToken();
      if (!token) {
        push({ variant: 'error', title: t('noReceipt') });
        return;
      }

      let res = await fetch(`${API_BASE}/payments/${paymentId}/receipt`, {
        headers: { Authorization: `Bearer ${token}`, accept: 'application/pdf' },
        credentials: 'include',
      });

      if (res.status === 401) {
        token = await refreshToken();
        if (!token) {
          push({ variant: 'error', title: t('noReceipt') });
          return;
        }
        res = await fetch(`${API_BASE}/payments/${paymentId}/receipt`, {
          headers: { Authorization: `Bearer ${token}`, accept: 'application/pdf' },
          credentials: 'include',
        });
      }

      if (!res.ok) {
        push({ variant: 'error', title: t('noReceipt') });
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `receipt-${paymentId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      push({ variant: 'error', title: t('noReceipt') });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button onClick={download} loading={loading}>
      {t('receiptDownload')}
    </Button>
  );
}
