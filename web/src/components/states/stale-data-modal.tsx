'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';

interface StaleDataModalProps {
  open: boolean;
  onClose?: () => void;
}

/** Modal shown on 409 Conflict — data changed elsewhere, reload required. */
export function StaleDataModal({ open, onClose }: StaleDataModalProps) {
  const t = useTranslations('error');
  return (
    <Modal
      open={open}
      onClose={onClose ?? (() => {})}
      title={t('conflict')}
      footer={
        <Button onClick={() => window.location.reload()} className="w-full">
          {t('upgradeCta')}
        </Button>
      }
    >
      <p className="text-sm text-ink-600">{t('conflict')}</p>
    </Modal>
  );
}

/** Convenience hook to control a <StaleDataModal> from a form. */
export function useStaleDataModal() {
  const [open, setOpen] = useState(false);
  return {
    open,
    show: () => setOpen(true),
    hide: () => setOpen(false),
  };
}
