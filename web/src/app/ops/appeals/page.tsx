'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { OpsRoleGate } from '@/components/ops/nav';
import { useOps } from '@/components/ops/ops-provider';
import {
  ActionDialog,
  formatOpsDate,
  QueueError,
  QueueLoading,
  SlaBadge,
} from '@/components/ops/ops-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useToast } from '@/components/ui/toast';
import { opsFetch } from '@/lib/ops-client';
import type { AppealItem } from '@/lib/ops-types';

const REASON_MIN = 5;
const REASON_MAX = 500;

type AppealStatus = 'open' | 'decided';
type AppealOutcome = 'uphold' | 'reverse';

export default function AppealsPage() {
  return (
    <OpsRoleGate roles={['seniorModerator']}>
      <AppealsWorkspace />
    </OpsRoleGate>
  );
}

function AppealsWorkspace() {
  const { session, loading: sessionLoading } = useOps();
  const { push } = useToast();
  const [status, setStatus] = useState<AppealStatus>('open');
  const [items, setItems] = useState<AppealItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AppealItem | null>(null);
  const [outcome, setOutcome] = useState<AppealOutcome>('uphold');
  const [reason, setReason] = useState('');
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadAppeals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await opsFetch<AppealItem[]>(`/ops/appeals?status=${status}`);
      setItems(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load appeals.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    if (!sessionLoading && session) void loadAppeals();
  }, [loadAppeals, session, sessionLoading]);

  function openDecision(item: AppealItem) {
    setSelected(item);
    setOutcome('uphold');
    setReason('');
    setDecisionError(null);
  }

  function closeDecision() {
    if (!submitting) setSelected(null);
  }

  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;

    const trimmedReason = reason.trim();
    if (trimmedReason.length < REASON_MIN || trimmedReason.length > REASON_MAX) {
      setDecisionError(`Reason must be between ${REASON_MIN} and ${REASON_MAX} characters.`);
      return;
    }

    setSubmitting(true);
    setDecisionError(null);
    try {
      await opsFetch(`/ops/appeals/${selected.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ outcome, reason: trimmedReason }),
      });
      push({ variant: 'success', title: 'Appeal decision saved.' });
      setSelected(null);
      await loadAppeals();
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Failed to save the appeal decision.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold">Appeals</h1>
          <p className="mt-1 text-sm text-ink-600">Review user appeals and record a final decision.</p>
        </div>
        <label className="block text-sm font-medium text-ink-700">
          Status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as AppealStatus)}
            className="mt-1.5 block w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none sm:w-44"
          >
            <option value="open">Open</option>
            <option value="decided">Decided</option>
          </select>
        </label>
      </div>

      {sessionLoading || loading ? (
        <QueueLoading label="Loading appeals..." />
      ) : error ? (
        <QueueError message={error} onRetry={() => void loadAppeals()} />
      ) : items.length === 0 ? (
        <EmptyState
          title={`No ${status} appeals`}
          description={status === 'open' ? 'There are no appeals waiting for a decision.' : 'No decided appeals were found.'}
        />
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <Card key={item.id} className="p-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="brand">{item.type}</Badge>
                    <Badge variant={item.status === 'open' ? 'warning' : 'success'}>{item.status}</Badge>
                    <span className="font-mono text-xs text-ink-500">Appeal {item.id}</span>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-ink-900">{item.body}</p>
                  <p className="mt-3 text-xs text-ink-500">
                    User <span className="font-mono">{item.userId}</span> · Created {formatOpsDate(item.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-start gap-3 lg:items-end">
                  <SlaBadge createdAt={item.createdAt} slaDue={item.slaDue} />
                  {item.status === 'open' ? (
                    <Button type="button" size="sm" onClick={() => openDecision(item)}>
                      Decide
                    </Button>
                  ) : null}
                </div>
              </div>

              {item.status === 'decided' ? (
                <div className="mt-5 rounded-lg border border-line bg-ink-50 p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink-700">Decision:</span>
                    <Badge variant={item.outcome === 'reverse' ? 'success' : 'neutral'}>
                      {item.outcome ?? 'Not recorded'}
                    </Badge>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-ink-800">
                    {item.resolution ?? 'No resolution details were recorded.'}
                  </p>
                  <p className="mt-3 text-xs text-ink-500">
                    Resolved by <span className="font-mono">{item.resolvedBy ?? 'Unknown'}</span> · {formatOpsDate(item.resolvedAt)}
                  </p>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {selected ? (
        <ActionDialog
          title="Decide appeal"
          description={`Record the outcome for ${selected.type} appeal ${selected.id}.`}
          onClose={closeDecision}
        >
          <form onSubmit={decide} className="space-y-5">
            <fieldset>
              <legend className="text-sm font-medium text-ink-700">Outcome</legend>
              <div className="mt-2 grid grid-cols-2 gap-3">
                {(['uphold', 'reverse'] as const).map((value) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-line p-3 text-sm capitalize text-ink-800"
                  >
                    <input
                      type="radio"
                      name="outcome"
                      value={value}
                      checked={outcome === value}
                      onChange={() => setOutcome(value)}
                      disabled={submitting}
                    />
                    {value}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block text-sm font-medium text-ink-700" htmlFor="appeal-reason">
              Decision reason
            </label>
            <textarea
              id="appeal-reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setDecisionError(null);
              }}
              minLength={REASON_MIN}
              maxLength={REASON_MAX}
              required
              rows={6}
              disabled={submitting}
              className="-mt-3 w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none"
              placeholder="Explain the evidence and rationale for this decision."
            />
            <div className="-mt-3 flex justify-between gap-3 text-xs text-ink-500">
              <span>{REASON_MIN}–{REASON_MAX} characters after trimming</span>
              <span>{reason.length}/{REASON_MAX}</span>
            </div>

            {decisionError ? (
              <p role="alert" className="rounded-lg bg-danger-50 p-3 text-sm text-danger-700">
                {decisionError}
              </p>
            ) : null}

            <div className="flex justify-end gap-3">
              <Button type="button" variant="ghost" onClick={closeDecision} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                Save decision
              </Button>
            </div>
          </form>
        </ActionDialog>
      ) : null}
    </div>
  );
}
