'use client';

import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import { OpsRoleGate } from '@/components/ops/nav';
import { useOps } from '@/components/ops/ops-provider';
import {
  formatOpsDate,
  QueueError,
  QueueLoading,
} from '@/components/ops/ops-ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { opsFetch } from '@/lib/ops-client';
import type { AuditEvent } from '@/lib/ops-types';

interface AuditFilters {
  entityType: string;
  entityId: string;
  from: string;
  to: string;
  limit: string;
}

const EMPTY_FILTERS: AuditFilters = {
  entityType: '',
  entityId: '',
  from: '',
  to: '',
  limit: '200',
};

export default function AuditPage() {
  return (
    <OpsRoleGate roles={['superadmin']}>
      <AuditWorkspace />
    </OpsRoleGate>
  );
}

function AuditWorkspace() {
  const { session, loading: sessionLoading } = useOps();
  const [draft, setDraft] = useState<AuditFilters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<AuditFilters>(EMPTY_FILTERS);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAudit = useCallback(async (filters: AuditFilters) => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (filters.entityType) params.set('entityType', filters.entityType);
    if (filters.entityId) params.set('entityId', filters.entityId);
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    params.set('limit', filters.limit || '200');

    try {
      const next = await opsFetch<AuditEvent[]>(`/ops/audit?${params.toString()}`);
      setEvents(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit events.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionLoading && session) void loadAudit(applied);
  }, [applied, loadAudit, session, sessionLoading]);

  function updateFilter(field: keyof AuditFilters, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplied({
      entityType: draft.entityType.trim(),
      entityId: draft.entityId.trim(),
      from: draft.from,
      to: draft.to,
      limit: draft.limit,
    });
  }

  function clearFilters() {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Audit log</h1>
        <p className="mt-1 text-sm text-ink-600">
          Inspect the append-only event history. Every audit query is also recorded in the audit log.
        </p>
      </div>

      <Card className="p-5">
        <form onSubmit={applyFilters} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              id="audit-entity-type"
              label="Entity type"
              value={draft.entityType}
              onChange={(event) => updateFilter('entityType', event.target.value)}
              maxLength={40}
              placeholder="listing"
            />
            <Input
              id="audit-entity-id"
              label="Entity ID"
              value={draft.entityId}
              onChange={(event) => updateFilter('entityId', event.target.value)}
              placeholder="24-character ID"
            />
            <Input
              id="audit-from"
              label="From"
              type="date"
              value={draft.from}
              onChange={(event) => updateFilter('from', event.target.value)}
            />
            <Input
              id="audit-to"
              label="To"
              type="date"
              value={draft.to}
              onChange={(event) => updateFilter('to', event.target.value)}
            />
            <Input
              id="audit-limit"
              label="Limit"
              type="number"
              min={1}
              max={500}
              step={1}
              required
              value={draft.limit}
              onChange={(event) => updateFilter('limit', event.target.value)}
            />
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Clear filters
            </Button>
            <Button type="submit" loading={loading && !sessionLoading}>
              Apply filters
            </Button>
          </div>
        </form>
      </Card>

      {sessionLoading || loading ? (
        <QueueLoading label="Loading audit events..." />
      ) : error ? (
        <QueueError message={error} onRetry={() => void loadAudit(applied)} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No audit events found"
          description="Try clearing or changing the filters, then apply them again."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-ink-50">
                  <th className="px-4 py-3 font-medium text-ink-600">Sequence</th>
                  <th className="px-4 py-3 font-medium text-ink-600">Actor</th>
                  <th className="px-4 py-3 font-medium text-ink-600">Action</th>
                  <th className="px-4 py-3 font-medium text-ink-600">Entity</th>
                  <th className="px-4 py-3 font-medium text-ink-600">Recorded</th>
                  <th className="px-4 py-3 text-right font-medium text-ink-600">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {events.map((event) => {
                  const expanded = expandedId === event._id;
                  return (
                    <Fragment key={event._id}>
                      <tr className="align-top hover:bg-ink-50/60">
                        <td className="px-4 py-3 font-mono text-xs text-ink-700">#{event.seq}</td>
                        <td className="px-4 py-3">
                          <Badge variant={event.actor === 'operator' ? 'brand' : 'neutral'}>{event.actor}</Badge>
                          <p className="mt-1 break-all font-mono text-xs text-ink-500">
                            {event.actorId ?? 'No actor ID'}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-medium text-ink-900">{event.action}</td>
                        <td className="px-4 py-3">
                          <p className="text-ink-800">{event.entityType ?? 'No entity type'}</p>
                          <p className="mt-1 break-all font-mono text-xs text-ink-500">
                            {event.entityId ?? 'No entity ID'}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-600">{formatOpsDate(event.at)}</td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-expanded={expanded}
                            onClick={() => setExpandedId(expanded ? null : event._id)}
                          >
                            {expanded ? 'Hide' : 'View'}
                          </Button>
                        </td>
                      </tr>
                      {expanded ? (
                        <tr className="bg-ink-50/70">
                          <td colSpan={6} className="px-5 py-5">
                            <dl className="grid gap-4 text-xs lg:grid-cols-2">
                              <div>
                                <dt className="font-semibold text-ink-700">Event ID / sequence</dt>
                                <dd className="mt-1 break-all font-mono text-ink-600">{event._id} / {event.seq}</dd>
                              </div>
                              <div>
                                <dt className="font-semibold text-ink-700">Previous hash</dt>
                                <dd className="mt-1 break-all font-mono text-ink-600">{event.prevHash}</dd>
                              </div>
                              <div className="lg:col-span-2">
                                <dt className="font-semibold text-ink-700">Event hash</dt>
                                <dd className="mt-1 break-all font-mono text-ink-600">{event.hash}</dd>
                              </div>
                            </dl>
                            <div className="mt-5 grid gap-4 lg:grid-cols-2">
                              <JsonPanel title="Before" value={event.before} />
                              <JsonPanel title="After" value={event.after} />
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

function JsonPanel({ title, value }: { title: string; value: unknown }) {
  return (
    <section>
      <h3 className="text-xs font-semibold text-ink-700">{title}</h3>
      <pre className="mt-2 max-h-96 overflow-auto rounded-lg border border-line bg-surface p-4 text-xs leading-5 text-ink-800">
        {JSON.stringify(value, null, 2) ?? 'null'}
      </pre>
    </section>
  );
}
