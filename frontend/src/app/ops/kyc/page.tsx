'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { OpsRoleGate } from '@/components/ops/nav';
import { useOps } from '@/components/ops/ops-provider';
import {
  ClaimCountdown,
  formatOpsDate,
  QueueError,
  QueueLoading,
  SlaBadge,
} from '@/components/ops/ops-ui';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useToast } from '@/components/ui/toast';
import { opsFetch } from '@/lib/ops-client';
import type { KycQueueItem } from '@/lib/ops-types';

const STATUSES = ['pending', 'pending-vendor', 'approved', 'rejected'] as const;
type KycStatus = (typeof STATUSES)[number];

export default function KycQueuePage() {
  return (
    <OpsRoleGate roles={['kycReviewer']}>
      <KycQueue />
    </OpsRoleGate>
  );
}

function KycQueue() {
  const { session, loading: sessionLoading } = useOps();
  const { push } = useToast();
  const [status, setStatus] = useState<KycStatus>('pending');
  const [items, setItems] = useState<KycQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await opsFetch<KycQueueItem[]>(
        `/ops/kyc?status=${encodeURIComponent(status)}&claim=false`,
      );
      setItems(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Failed to load the KYC queue.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    if (!sessionLoading && session) void loadQueue();
  }, [loadQueue, session, sessionLoading]);

  async function claimAvailable() {
    setClaiming(true);
    try {
      await opsFetch<KycQueueItem[]>(
        `/ops/kyc?status=${encodeURIComponent(status)}&claim=true`,
      );
      await loadQueue();
      push({ variant: 'success', title: 'Available KYC submissions claimed' });
    } catch (caught) {
      push({
        variant: 'error',
        title: 'Could not claim KYC submissions',
        description: caught instanceof Error ? caught.message : 'Please try again.',
      });
    } finally {
      setClaiming(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold text-ink-900">KYC review queue</h1>
          <p className="mt-1 text-sm text-ink-600">Review identity submissions and monitor claim locks and SLA.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div>
            <label htmlFor="kyc-status" className="block text-sm font-medium text-ink-700">
              Status
            </label>
            <select
              id="kyc-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as KycStatus)}
              className="mt-1.5 w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-sm text-ink-900 focus:border-brand-600 focus:outline-none sm:w-44"
            >
              {STATUSES.map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </div>
          <Button type="button" onClick={claimAvailable} loading={claiming} disabled={loading}>
            Claim available
          </Button>
        </div>
      </div>

      {sessionLoading || loading ? <QueueLoading label="Loading KYC queue..." /> : null}
      {!loading && error ? <QueueError message={error} onRetry={() => void loadQueue()} /> : null}
      {!loading && !error && items.length === 0 ? (
        <EmptyState
          title="No KYC submissions in this view"
          description={`There are no ${status} submissions to display.`}
        />
      ) : null}

      {!loading && !error && items.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[1180px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-ink-50">
                <th className="px-4 py-3 font-medium text-ink-600">Submission</th>
                <th className="px-4 py-3 font-medium text-ink-600">User</th>
                <th className="px-4 py-3 font-medium text-ink-600">Scope / attempt</th>
                <th className="px-4 py-3 font-medium text-ink-600">Status</th>
                <th className="px-4 py-3 font-medium text-ink-600">Age</th>
                <th className="px-4 py-3 font-medium text-ink-600">Created</th>
                <th className="px-4 py-3 font-medium text-ink-600">SLA</th>
                <th className="px-4 py-3 font-medium text-ink-600">Claim</th>
                <th className="px-4 py-3 text-right font-medium text-ink-600">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.map((item) => {
                const claimedByMe = item.claimedBy === session?.operatorId;
                const lockedByOther = Boolean(
                  !claimedByMe &&
                  item.claimedBy &&
                  item.lockUntil &&
                  new Date(item.lockUntil).getTime() > Date.now(),
                );

                return (
                  <tr key={item.id} className="align-top hover:bg-ink-50/60">
                    <td className="px-4 py-4 font-mono text-xs text-ink-600">{item.id}</td>
                    <td className="px-4 py-4 font-mono text-xs text-ink-600">{item.userId}</td>
                    <td className="px-4 py-4 text-ink-900">
                      <span className="capitalize">{item.scope}</span>
                      <span className="block text-xs text-ink-500">Attempt {item.attempt}</span>
                    </td>
                    <td className="px-4 py-4">
                      <Badge variant={statusVariant(item.status)}>{item.status}</Badge>
                    </td>
                    <td className="px-4 py-4 text-ink-700">{item.ageHours}h</td>
                    <td className="px-4 py-4 text-xs text-ink-600">{formatOpsDate(item.createdAt)}</td>
                    <td className="px-4 py-4">
                      <SlaBadge createdAt={item.createdAt} slaDue={item.slaDue} />
                    </td>
                    <td className="px-4 py-4">
                      <span className="mb-1 block text-xs text-ink-600">
                        {claimedByMe
                          ? 'Claimed by you'
                          : lockedByOther
                            ? `Claimed by ${item.claimedBy?.slice(-8)}`
                            : item.claimedBy
                              ? 'Claim lock expired'
                              : 'Unclaimed'}
                      </span>
                      <ClaimCountdown lockUntil={item.lockUntil} />
                    </td>
                    <td className="px-4 py-4 text-right">
                      {lockedByOther ? (
                        <Button type="button" size="sm" variant="ghost" disabled>
                          Locked by reviewer
                        </Button>
                      ) : (
                        <Link
                          href={`/ops/kyc/${item.id}`}
                          className={buttonClass({ variant: 'secondary', size: 'sm' })}
                        >
                          {claimedByMe ? 'Review claimed' : 'Review'}
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function statusVariant(status: string): BadgeVariant {
  switch (status) {
    case 'pending':
      return 'brand';
    case 'pending-vendor':
      return 'warning';
    case 'approved':
      return 'success';
    case 'rejected':
      return 'danger';
    default:
      return 'neutral';
  }
}
