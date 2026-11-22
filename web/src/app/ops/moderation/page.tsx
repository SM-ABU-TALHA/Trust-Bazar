'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { OpsRoleGate } from '@/components/ops/nav';
import { useOps } from '@/components/ops/ops-provider';
import {
  ActionDialog,
  ClaimCountdown,
  formatOpsDate,
  QueueError,
  QueueLoading,
  SlaBadge,
} from '@/components/ops/ops-ui';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { OpsApiException, opsFetch } from '@/lib/ops-client';
import type { ModerationActionResult, ModerationCase } from '@/lib/ops-types';

const STATUS_FILTERS = ['open', 'claimed', 'closed'] as const;
const ACTIONS = ['dismiss', 'warn', 'suspend', 'delist', 'ban'] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number];
type CaseAction = (typeof ACTIONS)[number];

interface ActionSelection {
  item: ModerationCase;
  action: CaseAction;
}

export default function ModerationPage() {
  return (
    <OpsRoleGate roles={['moderator', 'seniorModerator']}>
      <ModerationQueue />
    </OpsRoleGate>
  );
}

function ModerationQueue() {
  const { session, loading: sessionLoading } = useOps();
  const { push } = useToast();
  const [status, setStatus] = useState<StatusFilter>('open');
  const [items, setItems] = useState<ModerationCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [selection, setSelection] = useState<ActionSelection | null>(null);
  const [reasonCode, setReasonCode] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadCases = useCallback(async (nextStatus: StatusFilter) => {
    setLoading(true);
    setError(null);
    try {
      const next = await opsFetch<ModerationCase[]>(
        `/ops/moderation?status=${encodeURIComponent(nextStatus)}`,
      );
      setItems(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Failed to load moderation cases.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionLoading && session) void loadCases(status);
  }, [loadCases, session, sessionLoading, status]);

  async function claimCase(id: string) {
    setClaimingId(id);
    try {
      await opsFetch<ModerationCase>(`/ops/moderation/${encodeURIComponent(id)}/claim`, {
        method: 'POST',
      });
      push({ variant: 'success', title: 'Moderation case claimed' });
      if (status === 'claimed') {
        await loadCases(status);
      } else {
        setStatus('claimed');
      }
    } catch (caught) {
      push({
        variant: 'error',
        title: 'Could not claim the case',
        description: caught instanceof Error ? caught.message : 'Please try again.',
      });
      if (caught instanceof OpsApiException && caught.error.status === 409) {
        await loadCases(status);
      }
    } finally {
      setClaimingId(null);
    }
  }

  function openAction(item: ModerationCase, action: CaseAction) {
    setReasonCode('');
    setNote('');
    setSelection({ item, action });
  }

  function closeAction() {
    if (submitting) return;
    setSelection(null);
    setReasonCode('');
    setNote('');
  }

  async function submitAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedReason = reasonCode.trim();
    const trimmedNote = note.trim();
    if (
      !selection ||
      submitting ||
      trimmedReason.length < 3 ||
      trimmedReason.length > 64 ||
      trimmedNote.length > 500
    ) {
      return;
    }

    const { item, action } = selection;
    setSubmitting(true);
    try {
      const body: { action: CaseAction; reasonCode: string; note?: string } = {
        action,
        reasonCode: trimmedReason,
      };
      if (trimmedNote) body.note = trimmedNote;

      const result = await opsFetch<ModerationActionResult>(
        `/ops/moderation/${encodeURIComponent(item.id)}/action`,
        { method: 'POST', body: JSON.stringify(body) },
      );

      setSelection(null);
      setReasonCode('');
      setNote('');
      if (result.status === 'pending_second_approval') {
        push({
          variant: 'info',
          title: '202 pending_second_approval',
          description: 'The ban proposal requires a different senior moderator or superadmin to approve it.',
        });
      } else if (result.status === 'ban_applied') {
        push({
          variant: 'success',
          title: 'ban_applied',
          description: 'The second approval was accepted and the ban was applied.',
        });
      } else {
        push({
          variant: 'success',
          title: 'closed',
          description: `The ${action} action completed and the moderation case was closed.`,
        });
      }
      await loadCases(status);
    } catch (caught) {
      push({
        variant: 'error',
        title: 'Could not submit the moderation action',
        description: caught instanceof Error ? caught.message : 'Please try again.',
      });
      if (caught instanceof OpsApiException && caught.error.status === 409) {
        setSelection(null);
        await loadCases(status);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const validReason = reasonCode.trim().length >= 3 && reasonCode.trim().length <= 64;
  const validNote = note.trim().length <= 500;
  const approvingBan = Boolean(
    selection?.action === 'ban' &&
    selection.item.pendingBan?.proposedBy &&
    selection.item.pendingBan.proposedBy !== session?.operatorId,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold text-ink-900">Moderation queue</h1>
          <p className="mt-1 text-sm text-ink-600">Claim cases, review their snapshots, and record enforcement actions.</p>
        </div>
        <div>
          <label htmlFor="moderation-status" className="block text-sm font-medium text-ink-700">
            Status
          </label>
          <select
            id="moderation-status"
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
            className="mt-1.5 w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-sm text-ink-900 focus:border-brand-600 focus:outline-none sm:w-44"
          >
            {STATUS_FILTERS.map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
        </div>
      </div>

      {sessionLoading || loading ? <QueueLoading label="Loading moderation queue..." /> : null}
      {!loading && error ? <QueueError message={error} onRetry={() => void loadCases(status)} /> : null}
      {!loading && !error && items.length === 0 ? (
        <EmptyState
          title="No moderation cases in this view"
          description={`There are no ${status} cases to display.`}
        />
      ) : null}

      {!loading && !error && items.length > 0 ? (
        <div className="space-y-4">
          {items.map((item) => {
            const closed = item.status === 'closed';
            const activeLock = Boolean(
              item.lockUntil && new Date(item.lockUntil).getTime() > Date.now(),
            );
            const ownActiveClaim = item.claimedBy === session?.operatorId && activeLock;
            const lockedByOther = Boolean(
              item.claimedBy && item.claimedBy !== session?.operatorId && activeLock,
            );
            const proposedBy = item.pendingBan?.proposedBy ?? null;
            const proposedByMe = Boolean(proposedBy && proposedBy === session?.operatorId);
            const canApproveBan = Boolean(
              proposedBy &&
              !proposedByMe &&
              (session?.role === 'seniorModerator' || session?.role === 'superadmin'),
            );
            const banDisabled = Boolean(proposedBy && (proposedByMe || !canApproveBan));
            const banLabel = proposedByMe
              ? 'Awaiting second approval'
              : proposedBy && !canApproveBan
                ? 'Senior approval required'
                : proposedBy
                  ? 'Approve ban'
                  : 'Propose ban';

            return (
              <Card key={item.id} className="p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-mono text-sm font-semibold text-ink-900">{item.id}</h2>
                      <Badge variant={statusVariant(item.status)}>{item.status}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-ink-600">Source: {item.source}</p>
                  </div>
                  <SlaBadge createdAt={item.createdAt} slaDue={item.slaDue} />
                </div>

                <dl className="mt-4 grid gap-4 border-y border-line py-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Metadata label="Created" value={formatOpsDate(item.createdAt)} />
                  <Metadata label="SLA due" value={formatOpsDate(item.slaDue)} />
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">Claim</dt>
                    <dd className="mt-1">
                      <span className="block text-sm text-ink-700">
                        {ownActiveClaim
                          ? 'Claimed by you'
                          : lockedByOther
                            ? `Claimed by ${item.claimedBy?.slice(-8)}`
                            : item.claimedBy
                              ? 'Claim lock expired'
                              : 'Unclaimed'}
                      </span>
                      <span className="mt-1 block"><ClaimCountdown lockUntil={item.lockUntil} /></span>
                    </dd>
                  </div>
                  <Metadata
                    label="Recorded action"
                    value={item.action ? `${item.action} · ${item.reasonCode ?? 'No reason code'}` : 'None'}
                  />
                </dl>

                {proposedBy ? (
                  <div className="mt-4 rounded-lg border border-accent-600/30 bg-accent-50 p-3 text-sm text-accent-800">
                    <p className="font-medium">
                      {proposedByMe ? 'Your ban proposal is awaiting a second approver.' : 'A ban proposal is awaiting senior approval.'}
                    </p>
                    <p className="mt-1 text-xs">
                      Proposed by {proposedBy.slice(-8)} · {formatOpsDate(item.pendingBan?.proposedAt)} · {item.pendingBan?.reasonCode ?? 'No reason code'}
                    </p>
                  </div>
                ) : null}

                <div className="mt-4">
                  <h3 className="text-sm font-medium text-ink-800">Read-only snapshot</h3>
                  <pre
                    aria-label={`Snapshot for moderation case ${item.id}`}
                    className="mt-2 max-h-72 overflow-auto rounded-lg bg-ink-950 p-4 text-xs leading-relaxed text-ink-50"
                  >
                    {JSON.stringify(item.snapshot ?? null, null, 2)}
                  </pre>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {closed ? (
                    <span className="text-sm text-ink-500">Closed cases are read-only.</span>
                  ) : ownActiveClaim ? (
                    <>
                      {ACTIONS.map((action) => {
                        if (action === 'ban') {
                          return (
                            <Button
                              key={action}
                              type="button"
                              size="sm"
                              variant="danger"
                              disabled={banDisabled}
                              onClick={() => openAction(item, action)}
                            >
                              {banLabel}
                            </Button>
                          );
                        }
                        return (
                          <Button
                            key={action}
                            type="button"
                            size="sm"
                            variant={action === 'suspend' ? 'danger' : 'secondary'}
                            onClick={() => openAction(item, action)}
                          >
                            {actionLabel(action)}
                          </Button>
                        );
                      })}
                    </>
                  ) : lockedByOther ? (
                    <Button type="button" size="sm" variant="ghost" disabled>
                      Locked by another moderator
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      loading={claimingId === item.id}
                      disabled={claimingId !== null}
                      onClick={() => void claimCase(item.id)}
                    >
                      Claim
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}

      {selection ? (
        <ActionDialog
          title={`${selection.action === 'ban' ? banDialogTitle(approvingBan) : actionLabel(selection.action)} · case ${selection.item.id.slice(-8)}`}
          description={
            selection.action === 'ban'
              ? approvingBan
                ? 'Approve the pending ban as a different senior reviewer.'
                : 'Propose a ban. A different senior moderator or superadmin must approve it before it is applied.'
              : `Record a ${selection.action} action for this moderation case.`
          }
          onClose={closeAction}
        >
          <form className="space-y-4" onSubmit={submitAction}>
            <Input
              id="moderation-reason-code"
              name="reasonCode"
              label="Reason code"
              value={reasonCode}
              onChange={(event) => setReasonCode(event.target.value)}
              minLength={3}
              maxLength={64}
              required
              hint="Required, 3–64 characters after trimming."
              error={reasonCode.length > 0 && !validReason ? 'Enter between 3 and 64 characters.' : undefined}
            />
            <div>
              <label htmlFor="moderation-note" className="block text-sm font-medium text-ink-700">
                Note (optional)
              </label>
              <textarea
                id="moderation-note"
                name="note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
                rows={4}
                aria-describedby="moderation-note-hint"
                className="mt-1.5 w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none"
              />
              <p id="moderation-note-hint" className="mt-1 text-xs text-ink-500">
                Maximum 500 characters. {note.length}/500
              </p>
            </div>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" disabled={submitting} onClick={closeAction}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={selection.action === 'ban' || selection.action === 'suspend' ? 'danger' : 'primary'}
                loading={submitting}
                disabled={!validReason || !validNote}
              >
                {selection.action === 'ban'
                  ? approvingBan
                    ? 'Apply ban'
                    : 'Propose ban'
                  : `Confirm ${selection.action}`}
              </Button>
            </div>
          </form>
        </ActionDialog>
      ) : null}
    </div>
  );
}

function Metadata({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-ink-700">{value}</dd>
    </div>
  );
}

function actionLabel(action: CaseAction): string {
  return `${action.charAt(0).toUpperCase()}${action.slice(1)}`;
}

function banDialogTitle(approving: boolean): string {
  return approving ? 'Approve ban' : 'Propose ban';
}

function statusVariant(status: string): BadgeVariant {
  switch (status) {
    case 'open':
      return 'brand';
    case 'claimed':
      return 'warning';
    case 'closed':
      return 'success';
    default:
      return 'neutral';
  }
}
