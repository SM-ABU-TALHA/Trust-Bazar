'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function formatOpsDate(value: string | null | undefined): string {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not available' : `${dateFormatter.format(date)} BST`;
}

export function ClaimCountdown({ lockUntil }: { lockUntil: string | null }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!lockUntil) return <span className="text-xs text-ink-500">Unclaimed</span>;
  const seconds = Math.max(0, Math.ceil((new Date(lockUntil).getTime() - now) / 1000));
  if (seconds === 0) return <span className="text-xs text-ink-500">Lock expired</span>;
  const minutes = Math.floor(seconds / 60);
  return (
    <span className="font-mono text-xs text-ink-700" aria-label={`Claim lock ${minutes} minutes ${seconds % 60} seconds remaining`}>
      {String(minutes).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
    </span>
  );
}

export function SlaBadge({
  createdAt,
  slaDue,
}: {
  createdAt: string | null;
  slaDue: string | null;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!slaDue) return <Badge variant="neutral">SLA unavailable</Badge>;
  const due = new Date(slaDue).getTime();
  const created = createdAt ? new Date(createdAt).getTime() : due - 24 * 3_600_000;
  const total = Math.max(1, due - created);
  const elapsedRatio = (now - created) / total;

  if (now >= due) {
    return <Badge variant="danger">SLA breached · {formatOpsDate(slaDue)}</Badge>;
  }
  if (elapsedRatio >= 0.8) {
    return <Badge variant="warning">80% SLA · due {formatOpsDate(slaDue)}</Badge>;
  }
  return <Badge variant="success">On track · due {formatOpsDate(slaDue)}</Badge>;
}

export function QueueLoading({ label = 'Loading queue...' }: { label?: string }) {
  return (
    <div className="space-y-3" role="status" aria-label={label}>
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function QueueError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card className="p-6 text-center" role="alert">
      <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full border border-danger-600 font-semibold text-danger-600" aria-hidden="true">!</span>
      <p className="mt-3 text-sm text-danger-700">{message}</p>
      <Button type="button" variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
        Retry
      </Button>
    </Card>
  );
}

export function ActionDialog({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="ops-dialog-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-surface p-6 shadow-raised"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="ops-dialog-title" className="text-lg font-semibold">{title}</h2>
            {description ? <p className="mt-1 text-sm text-ink-600">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-ink-500 hover:bg-ink-100"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </section>
    </div>
  );
}
