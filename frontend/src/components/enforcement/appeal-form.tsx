'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiException } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { handleApiError } from '@/lib/error-handler';

type EnforcementState = 'warned' | 'suspended' | 'banned';

interface AppealFormProps {
  state: EnforcementState;
  referenceId: string;
  reasonCode?: string | null;
  untilLabel?: string | null;
  canAppeal?: boolean;
}

export function AppealForm({
  state,
  referenceId,
  reasonCode,
  untilLabel,
  canAppeal = true,
}: AppealFormProps) {
  const t = useTranslations('enforcement');
  const te = useTranslations('error');
  const { push } = useToast();

  const [appealReason, setAppealReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const showAppeal = (state === 'suspended' || state === 'banned') && canAppeal && !submitted;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const message = appealReason.trim();
    if (message.length < 10) return;
    setSubmitting(true);
    try {
      await apiFetch('/appeals', {
        method: 'POST',
        body: JSON.stringify({ type: 'enforcement', referenceId, message }),
      });
      setSubmitted(true);
      push({ variant: 'success', title: t('appealSubmitted') });
    } catch (err) {
      if (err instanceof ApiException && err.error.status === 422) {
        push({ variant: 'error', title: te('validation') });
      } else {
        handleApiError(err, te, { push });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {state === 'warned' ? (
        <p className="text-sm text-ink-700">{t('warnedBody')}</p>
      ) : state === 'suspended' ? (
        <p className="text-sm text-ink-700">
          {t('suspendedBody', { date: untilLabel ?? '—' })}
        </p>
      ) : (
        <p className="text-sm text-ink-700">{t('bannedBody')}</p>
      )}

      {reasonCode ? (
        <div className="rounded-lg bg-ink-50 px-4 py-3 text-sm text-ink-700">{reasonCode}</div>
      ) : null}

      {showAppeal ? (
        <form onSubmit={onSubmit} className="space-y-3">
          <label className="block text-sm font-medium text-ink-700">{t('appealReason')}</label>
          <textarea
            value={appealReason}
            onChange={(e) => setAppealReason(e.target.value)}
            rows={5}
            minLength={10}
            maxLength={2000}
            required
            className="w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 placeholder:text-ink-400 focus:border-brand-600 focus:outline-none"
          />
          <Button type="submit" loading={submitting}>
            {t('appealSubmit')}
          </Button>
        </form>
      ) : submitted ? (
        <p className="rounded-lg bg-success-50 px-4 py-3 text-sm text-success-700">
          {t('appealSubmitted')}
        </p>
      ) : state !== 'warned' ? (
        <p className="text-sm text-ink-500">{t('noAppeal')}</p>
      ) : null}
    </div>
  );
}
