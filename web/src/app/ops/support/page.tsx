'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { OpsRoleGate } from '@/components/ops/nav';
import { useOps } from '@/components/ops/ops-provider';
import {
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
import type { SupportTicket } from '@/lib/ops-types';

const MESSAGE_MAX = 2000;

type TicketStatus = 'open' | 'pending' | 'resolved' | 'closed';

const CANNED_REPLIES = [
  {
    label: 'Investigating',
    body: 'Thank you for contacting Trust Bazar support. We are investigating this issue and will update you as soon as we have more information.',
  },
  {
    label: 'Request details',
    body: 'Please share any relevant listing, order, or payment reference and describe what happened so we can investigate further.',
  },
  {
    label: 'Resolved guidance',
    body: 'We have completed our review and taken the appropriate action. Please reply to this ticket if you need any further assistance.',
  },
];

export default function SupportPage() {
  return (
    <OpsRoleGate roles={['moderator', 'seniorModerator']}>
      <SupportWorkspace />
    </OpsRoleGate>
  );
}

function SupportWorkspace() {
  const { session, loading: sessionLoading } = useOps();
  const { push } = useToast();
  const [status, setStatus] = useState<TicketStatus>('open');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await opsFetch<SupportTicket[]>(`/ops/support?status=${status}`);
      setTickets(next);
      setSelectedId((current) =>
        current && next.some((ticket) => ticket.id === current) ? current : next[0]?.id ?? null,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load support tickets.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    if (!sessionLoading && session) void loadTickets();
  }, [loadTickets, session, sessionLoading]);

  useEffect(() => {
    setReply('');
    setReplyError(null);
  }, [selectedId]);

  const selected = tickets.find((ticket) => ticket.id === selectedId) ?? null;

  function selectTicket(id: string) {
    setSelectedId(id);
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;

    const body = reply.trim();
    if (!body || body.length > MESSAGE_MAX) {
      setReplyError(`Reply must be between 1 and ${MESSAGE_MAX} characters.`);
      return;
    }

    setSending(true);
    setReplyError(null);
    try {
      await opsFetch(`/ops/support/${selected.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
      push({ variant: 'success', title: 'Reply sent.', description: 'The ticket is now pending.' });
      setReply('');
      if (status === 'pending') {
        await loadTickets();
      } else {
        setStatus('pending');
      }
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Failed to send the reply.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold">Support</h1>
          <p className="mt-1 text-sm text-ink-600">Review ticket history and reply to customers.</p>
        </div>
        <label className="block text-sm font-medium text-ink-700">
          Status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as TicketStatus)}
            className="mt-1.5 block w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none sm:w-44"
          >
            <option value="open">Open</option>
            <option value="pending">Pending</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </label>
      </div>

      {sessionLoading || loading ? (
        <QueueLoading label="Loading support tickets..." />
      ) : error ? (
        <QueueError message={error} onRetry={() => void loadTickets()} />
      ) : tickets.length === 0 ? (
        <EmptyState
          title={`No ${status} tickets`}
          description="There are no support tickets in this queue."
        />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.5fr)]">
          <Card className="divide-y divide-line overflow-hidden">
            {tickets.map((ticket) => (
              <button
                key={ticket.id}
                type="button"
                onClick={() => selectTicket(ticket.id)}
                aria-pressed={selectedId === ticket.id}
                className={`block w-full p-4 text-left transition-colors ${
                  selectedId === ticket.id ? 'bg-brand-50' : 'bg-surface hover:bg-ink-50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink-900">{ticket.subject}</p>
                    <p className="mt-1 truncate font-mono text-xs text-ink-500">{ticket.id}</p>
                  </div>
                  <Badge variant={statusVariant(ticket.status)}>{ticket.status}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <SlaBadge createdAt={ticket.createdAt} slaDue={ticket.slaDue} />
                  <span className="text-xs text-ink-500">{ticket.messages.length} messages</span>
                </div>
              </button>
            ))}
          </Card>

          {selected ? (
            <Card className="overflow-hidden">
              <div className="border-b border-line p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <h2 className="text-lg font-semibold text-ink-900">{selected.subject}</h2>
                    <p className="mt-1 text-xs text-ink-500">
                      Ticket <span className="font-mono">{selected.id}</span> · User{' '}
                      <span className="font-mono">{selected.userId}</span>
                    </p>
                    <p className="mt-1 text-xs text-ink-500">
                      Created {formatOpsDate(selected.createdAt)} · Last reply {formatOpsDate(selected.lastReplyAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant={statusVariant(selected.status)}>{selected.status}</Badge>
                    <SlaBadge createdAt={selected.createdAt} slaDue={selected.slaDue} />
                  </div>
                </div>
              </div>

              <div className="max-h-[32rem] space-y-4 overflow-y-auto bg-ink-50/60 p-5" aria-label="Ticket messages">
                {selected.messages.map((message) => (
                  <article key={message.id} className="rounded-lg border border-line bg-surface p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium capitalize text-ink-800">
                        {message.authorType === 'user' ? 'Customer' : message.authorType === 'operator' ? 'Operator' : message.authorType}
                      </p>
                      <time className="text-xs text-ink-500">{formatOpsDate(message.at)}</time>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink-900">{message.body}</p>
                  </article>
                ))}
              </div>

              <form onSubmit={sendReply} className="space-y-4 border-t border-line p-5">
                <div>
                  <p className="text-sm font-medium text-ink-700">Canned replies</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CANNED_REPLIES.map((canned) => (
                      <Button
                        key={canned.label}
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={sending}
                        onClick={() => {
                          setReply(canned.body);
                          setReplyError(null);
                        }}
                      >
                        {canned.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <label htmlFor="support-reply" className="block text-sm font-medium text-ink-700">
                  Reply
                </label>
                <textarea
                  id="support-reply"
                  value={reply}
                  onChange={(event) => {
                    setReply(event.target.value);
                    setReplyError(null);
                  }}
                  minLength={1}
                  maxLength={MESSAGE_MAX}
                  required
                  rows={5}
                  disabled={sending}
                  className="-mt-2 w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none"
                  placeholder="Write a response to the customer."
                />
                <div className="-mt-2 flex justify-between gap-3 text-xs text-ink-500">
                  <span>Reply is editable before sending</span>
                  <span>{reply.length}/{MESSAGE_MAX}</span>
                </div>

                {replyError ? (
                  <p role="alert" className="rounded-lg bg-danger-50 p-3 text-sm text-danger-700">
                    {replyError}
                  </p>
                ) : null}

                <div className="flex justify-end">
                  <Button type="submit" loading={sending} disabled={!reply.trim()}>
                    Send reply
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}

function statusVariant(status: string): 'neutral' | 'brand' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'open':
      return 'brand';
    case 'pending':
      return 'warning';
    case 'resolved':
      return 'success';
    case 'closed':
      return 'neutral';
    default:
      return 'neutral';
  }
}
