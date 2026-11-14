'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { io, type Socket } from 'socket.io-client';
import { apiFetch, ApiException } from '@/lib/api-client';
import { authStore } from '@/lib/auth-store';
import { useAuth } from '@/components/auth/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { formatBdt, type Locale } from '@/lib/format';
import type { ChatMessage, Offer } from '@/lib/types';

type SendStatus = 'sent' | 'pending' | 'failed';

interface DisplayMessage extends ChatMessage {
  status?: SendStatus;
}

interface ReportPayload {
  reason: string;
  comment?: string;
}

const REPORT_REASONS = [
  'spam',
  'fraud',
  'harassment',
  'prohibited_item',
  'other',
] as const;

function socketOrigin(): string {
  const base = (
    process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1'
  ).replace(/\/$/, '');
  return base.replace(/\/api\/v\d+$/, '');
}

function makeClientMsgId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ChatThread({ threadId }: { threadId: string }) {
  const t = useTranslations('chat');
  const { user } = useAuth();
  const { push } = useToast();

  const [messages, setMessages] = useState<DisplayMessage[] | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [phone, setPhone] = useState<string | null>(null);
  const [revealCount, setRevealCount] = useState(0);
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [counterOfferId, setCounterOfferId] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportComment, setReportComment] = useState('');

  const socketRef = useRef<Socket | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const currentUserId = user?.id ?? '';

  // Load initial messages
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ items: ChatMessage[]; meta: { before?: string | null } }>(
          `/chat/threads/${encodeURIComponent(threadId)}/messages?limit=50`,
        );
        if (active) setMessages(res.items);
      } catch (err) {
        if (active) {
          push({
            variant: 'error',
            title: err instanceof ApiException ? err.error.message : t('failed'),
          });
          setMessages([]);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [threadId, t, push]);

  // Socket connection + listeners
  useEffect(() => {
    const token = authStore.getToken();
    if (!token) return;

    const socket = io(socketOrigin(), {
      auth: { token },
      transports: ['websocket'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('thread:join', { threadId });
    });

    socket.on('message:new', (msg: ChatMessage) => {
      setMessages((prev) => {
        if (!prev) return [msg];
        if (msg.clientMsgId && prev.some((m) => m.clientMsgId === msg.clientMsgId)) return prev;
        return [...prev, msg];
      });
    });

    socket.on('offer:update', (msg: ChatMessage) => {
      setMessages((prev) =>
        prev
          ? prev.map((m) => (m.id === msg.id || (msg.clientMsgId && m.clientMsgId === msg.clientMsgId) ? msg : m))
          : prev,
      );
    });

    socket.on('thread:blocked', () => setBlocked(true));

    socket.on('connect_error', () => {
      setMessages((prev) =>
        prev
          ? prev.map((m) => (m.status === 'pending' ? { ...m, status: 'failed' } : m))
          : prev,
      );
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [threadId]);

  // Auto scroll
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const replaceOptimistic = useCallback((clientMsgId: string, next: Partial<DisplayMessage>) => {
    setMessages((prev) =>
      prev
        ? prev.map((m) => (m.clientMsgId === clientMsgId ? { ...m, ...next } : m))
        : prev,
    );
  }, []);

  const sendViaRest = useCallback(
    async (clientMsgId: string, text: string) => {
      try {
        const msg = await apiFetch<ChatMessage>(
          `/chat/threads/${encodeURIComponent(threadId)}/messages`,
          {
            method: 'POST',
            body: JSON.stringify({ clientMsgId, body: text }),
          },
        );
        replaceOptimistic(clientMsgId, { ...msg, status: 'sent' });
      } catch {
        replaceOptimistic(clientMsgId, { status: 'failed' });
      }
    },
    [threadId, replaceOptimistic],
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || blocked) return;
      const clientMsgId = makeClientMsgId();
      const optimistic: DisplayMessage = {
        id: clientMsgId,
        clientMsgId,
        senderId: currentUserId,
        body: trimmed,
        createdAt: new Date().toISOString(),
        kind: 'text',
        status: 'pending',
      };
      setMessages((prev) => (prev ? [...prev, optimistic] : [optimistic]));
      setBody('');
      setSending(true);

      const socket = socketRef.current;
      if (socket && socket.connected) {
        socket.emit(
          'message:send',
          { threadId, clientMsgId, body: trimmed },
          (ack: { ok: boolean; message?: ChatMessage; error?: string }) => {
            setSending(false);
            if (ack?.ok) {
              replaceOptimistic(clientMsgId, { ...(ack.message ?? {}), status: 'sent' });
            } else {
              replaceOptimistic(clientMsgId, { status: 'failed' });
            }
          },
        );
      } else {
        await sendViaRest(clientMsgId, trimmed);
        setSending(false);
      }
    },
    [blocked, currentUserId, replaceOptimistic, sendViaRest, threadId],
  );

  const retryMessage = (clientMsgId: string) => {
    const msg = messages?.find((m) => m.clientMsgId === clientMsgId);
    if (!msg) return;
    replaceOptimistic(clientMsgId, { status: 'pending' });
    void sendMessage(msg.body);
  };

  const submitOffer = async () => {
    const amount = Number(offerAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    try {
      await apiFetch<Offer>(`/chat/threads/${encodeURIComponent(threadId)}/offers`, {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
      setOfferOpen(false);
      setOfferAmount('');
    } catch (err) {
      push({ variant: 'error', title: err instanceof ApiException ? err.error.message : t('failed') });
    }
  };

  const respondOffer = async (offerId: string, action: 'accept' | 'decline' | 'counter') => {
    try {
      const body: { action: string; counterAmount?: number } = { action };
      if (action === 'counter') {
        const amount = Number(offerAmount);
        if (!Number.isFinite(amount) || amount <= 0) return;
        body.counterAmount = amount;
      }
      await apiFetch(`/offers/${encodeURIComponent(offerId)}/respond`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setCounterOfferId(null);
      setOfferAmount('');
    } catch (err) {
      push({ variant: 'error', title: err instanceof ApiException ? err.error.message : t('failed') });
    }
  };

  const revealPhone = async () => {
    try {
      const res = await apiFetch<{ phone: string }>(
        `/chat/threads/${encodeURIComponent(threadId)}/reveal`,
      );
      setPhone(res.phone);
      setRevealCount((c) => c + 1);
    } catch (err) {
      push({ variant: 'error', title: err instanceof ApiException ? err.error.message : t('failed') });
    }
  };

  const blockThread = async () => {
    try {
      await apiFetch(`/chat/threads/${encodeURIComponent(threadId)}/block`, { method: 'POST' });
      setBlocked(true);
      push({ variant: 'info', title: t('blocked') });
    } catch (err) {
      push({ variant: 'error', title: err instanceof ApiException ? err.error.message : t('failed') });
    }
  };

  const submitReport = async () => {
    try {
      const payload: ReportPayload = { reason: reportReason };
      if (reportComment.trim()) payload.comment = reportComment.trim();
      await apiFetch(`/chat/threads/${encodeURIComponent(threadId)}/report`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setReportOpen(false);
      setReportComment('');
      push({ variant: 'success', title: t('reported') });
    } catch (err) {
      push({ variant: 'error', title: err instanceof ApiException ? err.error.message : t('failed') });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(body);
  };

  const sorted = useMemo(
    () =>
      messages
        ? [...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        : null,
    [messages],
  );

  return (
    <div className="flex h-[70vh] flex-col rounded-xl border border-line bg-surface">
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h1 className="text-lg font-semibold">{t('inboxTitle')}</h1>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => setOfferOpen(true)} disabled={blocked}>
            {t('offerTitle')}
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={revealPhone} disabled={blocked}>
            {t('reveal')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setReportOpen(true)} disabled={blocked}>
            {t('report')}
          </Button>
          <Button type="button" size="sm" variant="danger" onClick={blockThread} disabled={blocked}>
            {t('block')}
          </Button>
        </div>
      </header>

      {phone ? (
        <div className="border-b border-line bg-brand-50 px-4 py-2 text-sm text-brand-900">
          {t('revealUsed', { count: revealCount })} <span className="font-mono">{phone}</span>
        </div>
      ) : null}

      {blocked ? (
        <div className="border-b border-line bg-danger-50 px-4 py-2 text-sm text-danger-700">
          {t('blocked')}
        </div>
      ) : null}

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {sorted === null ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-2/3" />
            ))}
          </div>
        ) : sorted.length === 0 ? (
          <EmptyState title={t('threadEmpty')} />
        ) : (
          sorted.map((m) => (
            <MessageBubble
              key={m.id}
              message={m}
              isMine={m.senderId === currentUserId}
              onRetry={() => m.clientMsgId && retryMessage(m.clientMsgId)}
              onRespond={(action) => m.offer?.id && respondOffer(m.offer.id, action)}
              onCounter={() => m.offer?.id && setCounterOfferId(m.offer.id)}
              counterOpen={counterOfferId === m.offer?.id}
              counterAmount={offerAmount}
              setCounterAmount={setOfferAmount}
            />
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-line p-3">
        <Input
          name="message"
          label=""
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t('sendPlaceholder')}
          disabled={blocked}
          className="flex-1"
        />
        <Button type="submit" disabled={blocked || !body.trim() || sending} loading={sending}>
          {sending ? t('sending') : t('send')}
        </Button>
      </form>

      <Modal open={offerOpen} onClose={() => setOfferOpen(false)} title={t('offerTitle')}>
        <div className="space-y-3">
          <Input
            name="offerAmount"
            label={t('offerAmount')}
            type="number"
            min={1}
            value={offerAmount}
            onChange={(e) => setOfferAmount(e.target.value)}
          />
          <Button onClick={submitOffer} disabled={!offerAmount}>
            {t('offerSubmit')}
          </Button>
        </div>
      </Modal>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title={t('report')}>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink-700">{t('reportCategory')}</label>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <Input
            name="reportComment"
            label={t('reportComment')}
            value={reportComment}
            onChange={(e) => setReportComment(e.target.value)}
          />
          <Button onClick={submitReport}>{t('reportSubmit')}</Button>
        </div>
      </Modal>
    </div>
  );
}

interface BubbleProps {
  message: DisplayMessage;
  isMine: boolean;
  onRetry: () => void;
  onRespond: (action: 'accept' | 'decline' | 'counter') => void;
  onCounter: () => void;
  counterOpen: boolean;
  counterAmount: string;
  setCounterAmount: (v: string) => void;
}

function MessageBubble({
  message,
  isMine,
  onRetry,
  onRespond,
  onCounter,
  counterOpen,
  counterAmount,
  setCounterAmount,
}: BubbleProps) {
  const t = useTranslations('chat');

  if (message.kind === 'offer' && message.offer) {
    return (
      <Card className={`mx-auto max-w-xs p-3 text-center ${isMine ? '' : ''}`}>
        <p className="text-sm text-ink-600">{t('offerCardPending', { amount: message.offer.amount })}</p>
        <p className="mt-1 text-lg font-semibold text-brand-800">
          {formatBdt(message.offer.amount, 'en' as Locale)}
        </p>
        {message.offer.status === 'pending' && !isMine ? (
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button size="sm" onClick={() => onRespond('accept')}>
              {t('accept')}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onRespond('decline')}>
              {t('decline')}
            </Button>
            <Button size="sm" variant="ghost" onClick={onCounter}>
              {t('counter')}
            </Button>
          </div>
        ) : (
          <Badge variant={message.offer.status === 'accepted' ? 'success' : 'neutral'}>
            {message.offer.status}
          </Badge>
        )}
        {counterOpen ? (
          <div className="mt-2 flex items-center gap-2">
            <Input
              name="counterAmount"
              label=""
              type="number"
              value={counterAmount}
              onChange={(e) => setCounterAmount(e.target.value)}
              placeholder={t('counterAmount')}
            />
            <Button size="sm" onClick={() => onRespond('counter')}>
              {t('counter')}
            </Button>
          </div>
        ) : null}
      </Card>
    );
  }

  if (message.kind === 'system') {
    return (
      <p className="text-center text-xs text-ink-400">{message.body}</p>
    );
  }

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${
          isMine ? 'bg-brand-700 text-white' : 'bg-ink-100 text-ink-900'
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        {message.status === 'failed' ? (
          <button
            type="button"
            onClick={onRetry}
            className={`mt-1 text-xs underline ${isMine ? 'text-white/80' : 'text-danger-700'}`}
          >
            {t('failed')}
          </button>
        ) : message.status === 'pending' ? (
          <p className={`mt-0.5 text-[10px] ${isMine ? 'text-white/60' : 'text-ink-400'}`}>
            {t('sending')}
          </p>
        ) : null}
      </div>
    </div>
  );
}
