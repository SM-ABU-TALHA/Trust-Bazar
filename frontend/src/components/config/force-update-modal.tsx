'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch } from '@/lib/api-client';
import { Modal } from '@/components/ui/modal';

interface AppConfig {
  minVersion: { web?: string };
  featureFlags: Record<string, boolean>;
  geoLaunch: string[];
  apiVersion: string;
}

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function ForceUpdateModal() {
  const t = useTranslations('error');
  const [open, setOpen] = useState(false);
  const current = process.env.NEXT_PUBLIC_APP_VERSION ?? '0.0.1';

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const config = await apiFetch<AppConfig>('/config', { auth: false });
        const min = config.minVersion?.web;
        if (min && compareSemver(current, min) < 0 && active) {
          setOpen(true);
        }
      } catch {
        /* public config may be unavailable in dev */
      }
    })();
    return () => {
      active = false;
    };
  }, [current]);

  return (
    <Modal open={open} onClose={() => setOpen(false)} title={t('upgradeTitle')}>
      <p className="text-sm text-ink-600">{t('upgradeBody')}</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-4 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white"
      >
        {t('upgradeCta')}
      </button>
    </Modal>
  );
}
