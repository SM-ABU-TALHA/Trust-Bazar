'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiException } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { handleApiError } from '@/lib/error-handler';

type TicketCategory = 'account' | 'kyc' | 'payment' | 'listing' | 'safety' | 'other';

const TICKET_CATEGORIES: TicketCategory[] = [
  'account',
  'kyc',
  'payment',
  'listing',
  'safety',
  'other',
];

interface TicketSummary {
  id: string;
  subject: string;
  status: string;
  createdAt: string;
  messagesCount?: number;
}

interface TicketMessage {
  id: string;
  authorType: 'user' | 'operator';
  body: string;
  at: string;
}

export function SupportPage() {
  const t = useTranslations('support');
  const ts = useTranslations('seller');
  const te = useTranslations('error');
  const { push } = useToast();

  const [tickets, setTickets] = useState<TicketSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  const [category, setCategory] = useState<TicketCategory>('account');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [creating, setCreating] = useState(false);

  const [reply, setReply] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  async function loadTickets() {
    setLoading(true);
    try {
      const res = await apiFetch<TicketSummary[]>('/me/support/tickets');
      setTickets(res ?? []);
    } catch (err) {
      handleApiError(err, te, { push });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTickets();
  }, []);

  async function openTicket(id: string) {
    setSelectedId(id);
    setLoadingThread(true);
    setMessages([]);
    try {
      const res = await apiFetch<TicketMessage[]>(`/support/tickets/${id}/messages`);
      setMessages(res ?? []);
    } catch (err) {
      handleApiError(err, te, { push });
    } finally {
      setLoadingThread(false);
    }
  }

  async function createTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setCreating(true);
    try {
      const res = await apiFetch<{ ticketId: string; slaDue: string }>('/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject: subject.trim(), body: message.trim(), category }),
      });
      setSubject('');
      setMessage('');
      await loadTickets();
      if (res?.ticketId) await openTicket(res.ticketId);
    } catch (err) {
      if (err instanceof ApiException && err.error.status === 422) {
        push({ variant: 'error', title: te('validation') });
      } else {
        handleApiError(err, te, { push });
      }
    } finally {
      setCreating(false);
    }
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !reply.trim()) return;
    setSendingReply(true);
    try {
      await apiFetch(`/support/tickets/${selectedId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: reply.trim() }),
      });
      setReply('');
      await openTicket(selectedId);
    } catch (err) {
      if (err instanceof ApiException && err.error.status === 422) {
        push({ variant: 'error', title: te('validation') });
      } else {
        handleApiError(err, te, { push });
      }
    } finally {
      setSendingReply(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>

        <form onSubmit={createTicket} className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <h2 className="text-base font-medium">{t('newTicket')}</h2>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink-700">{ts('formCategory')}</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as TicketCategory)}
              className="w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none"
            >
              {TICKET_CATEGORIES.map((value) => (
                <option key={value} value={value}>
                  {t(`categories.${value}`)}
                </option>
              ))}
            </select>
          </div>
          <Input
            label={t('subject')}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            minLength={5}
            maxLength={120}
            required
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink-700">{t('message')}</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              minLength={10}
              maxLength={2000}
              required
              className="w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 placeholder:text-ink-400 focus:border-brand-600 focus:outline-none"
            />
          </div>
          <Button type="submit" loading={creating}>
            {t('submit')}
          </Button>
        </form>

        <div className="space-y-2">
          {loading ? (
            <p className="text-sm text-ink-500">…</p>
          ) : tickets.length === 0 ? (
            <p className="text-sm text-ink-500">{t('empty')}</p>
          ) : (
            tickets.map((ticket) => (
              <button
                key={ticket.id}
                type="button"
                onClick={() => openTicket(ticket.id)}
                className={`w-full rounded-lg border px-4 py-3 text-left transition-colors ${
                  selectedId === ticket.id
                    ? 'border-brand-600 bg-brand-50'
                    : 'border-line bg-surface hover:bg-ink-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink-900">{ticket.subject}</span>
                  <span className="text-xs text-ink-500">{ticket.status}</span>
                </div>
                <p className="mt-0.5 text-xs text-ink-500">
                  {new Date(ticket.createdAt).toLocaleDateString()}
                </p>
              </button>
            ))
          )}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        {selectedId ? (
          <div className="flex h-full flex-col">
            <div className="flex-1 space-y-3 overflow-y-auto">
              {loadingThread ? (
                <p className="text-sm text-ink-500">…</p>
              ) : (
                messages.map((msg) => {
                  const mine = msg.authorType === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                        mine
                          ? 'ml-auto bg-brand-600 text-white'
                          : 'bg-ink-100 text-ink-900'
                      }`}
                    >
                      {msg.body}
                    </div>
                  );
                })
              )}
            </div>
            <form onSubmit={sendReply} className="mt-4 flex gap-2">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder={t('reply')}
                className="flex-1 rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-sm focus:border-brand-600 focus:outline-none"
              />
              <Button type="submit" loading={sendingReply}>
                {t('sendReply')}
              </Button>
            </form>
          </div>
        ) : (
          <p className="text-sm text-ink-500">{t('empty')}</p>
        )}
      </section>
    </div>
  );
}
