'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KYC_REASON_CODES } from '@trust/shared/constants';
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
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { OpsApiException, opsFetch } from '@/lib/ops-client';
import type { KycDetail } from '@/lib/ops-types';

type Decision = 'approve' | 'reject';
type ReasonCode = (typeof KYC_REASON_CODES)[number];
type DocumentSlot = 'front' | 'back' | 'selfie';

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_DOCUMENT_TYPES = ['image/jpeg', 'image/png'];

export default function KycDetailPage() {
  return (
    <OpsRoleGate roles={['kycReviewer']}>
      <KycDetailView />
    </OpsRoleGate>
  );
}

function KycDetailView() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { session, loading: sessionLoading } = useOps();
  const { push } = useToast();
  const [detail, setDetail] = useState<KycDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reasonCode, setReasonCode] = useState<ReasonCode | ''>('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<DocumentSlot | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await opsFetch<KycDetail>(`/ops/kyc/${encodeURIComponent(id)}`);
      setDetail(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Failed to load the KYC submission.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!sessionLoading && session && id) void loadDetail();
  }, [id, loadDetail, session, sessionLoading]);

  const alreadyDecided = detail ? !['pending', 'pending-vendor'].includes(detail.status) : false;
  const claimedByOther = Boolean(
    detail?.claimedBy &&
    detail.claimedBy !== session?.operatorId &&
    detail.lockUntil &&
    new Date(detail.lockUntil).getTime() > Date.now(),
  );
  const canDecide = Boolean(detail && !alreadyDecided && !claimedByOther && !submitting);

  async function uploadDocument(slot: DocumentSlot, file: File) {
    if (!ALLOWED_DOCUMENT_TYPES.includes(file.type)) {
      push({
        variant: 'error',
        title: 'Unsupported file',
        description: 'Upload a JPG or PNG image.',
      });
      return;
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      push({
        variant: 'error',
        title: 'Image too large',
        description: 'KYC documents must be 5 MB or smaller.',
      });
      return;
    }

    setUploadingSlot(slot);
    try {
      await opsFetch(`/ops/kyc/${encodeURIComponent(id)}/documents?slot=${slot}`, {
        method: 'POST',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      await loadDetail();
      push({
        variant: 'success',
        title: 'Document uploaded',
        description: 'The submission is back in the review queue.',
      });
    } catch (caught) {
      push({
        variant: 'error',
        title: 'Could not upload the document',
        description: caught instanceof Error ? caught.message : 'Please try again.',
      });
    } finally {
      setUploadingSlot(null);
    }
  }

  async function submitDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !decision || !canDecide || (decision === 'reject' && !reasonCode)) return;

    setSubmitting(true);
    const submittedDecision = decision;
    try {
      const body: { decision: Decision; reasonCode?: ReasonCode } = { decision };
      if (decision === 'reject' && reasonCode) body.reasonCode = reasonCode;
      await opsFetch(`/ops/kyc/${encodeURIComponent(detail.id)}/decide`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setDecision(null);
      setReasonCode('');
      await loadDetail();
      push({
        variant: 'success',
        title: submittedDecision === 'approve' ? 'KYC approved' : 'KYC rejected',
        description: 'The submission has been refreshed with its latest status.',
      });
    } catch (caught) {
      if (caught instanceof OpsApiException && caught.error.status === 409) {
        setDecision(null);
        setReasonCode('');
        await loadDetail();
        push({
          variant: 'error',
          title: 'KYC review conflict',
          description: 'The submission changed or is claimed by another reviewer. The latest state has been loaded.',
        });
      } else {
        push({
          variant: 'error',
          title: 'Could not submit the KYC decision',
          description: caught instanceof Error ? caught.message : 'Please try again.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-900">KYC submission</h1>
          {detail ? <p className="mt-1 font-mono text-xs text-ink-500">{detail.id}</p> : null}
        </div>
        <Link href="/ops/kyc" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
          Back to KYC queue
        </Link>
      </div>

      {(sessionLoading || loading) && !detail ? <QueueLoading label="Loading KYC submission..." /> : null}
      {!loading && error && !detail ? (
        <QueueError message={error} onRetry={() => void loadDetail()} />
      ) : null}

      {detail ? (
        <div className="space-y-6" aria-busy={loading || undefined}>
          {error ? <QueueError message={error} onRetry={() => void loadDetail()} /> : null}

          <Card className="p-5">
            <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <DetailField label="User ID" value={detail.userId} mono />
              <DetailField label="Scope" value={detail.scope} />
              <DetailField label="Attempt" value={String(detail.attempt)} />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">Status</dt>
                <dd className="mt-1"><Badge variant={statusVariant(detail.status)}>{detail.status}</Badge></dd>
              </div>
              <DetailField label="Reason code" value={detail.reasonCode ?? 'Not provided'} />
              <DetailField label="Created" value={formatOpsDate(detail.createdAt)} />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">SLA</dt>
                <dd className="mt-1"><SlaBadge createdAt={detail.createdAt} slaDue={detail.slaDue} /></dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">Claim lock</dt>
                <dd className="mt-1">
                  <ClaimCountdown lockUntil={detail.lockUntil} />
                  <span className="mt-1 block text-xs text-ink-500">
                    {detail.claimedBy === session?.operatorId
                      ? 'Claimed by you'
                      : claimedByOther
                        ? `Claimed by ${detail.claimedBy?.slice(-8)}`
                        : detail.claimedBy
                          ? 'Previous claim expired'
                          : 'No active claimant'}
                  </span>
                </dd>
              </div>
            </dl>
          </Card>

          {detail.applicant ? (
            <Card className="p-5">
              <h2 className="text-lg font-semibold text-ink-900">Applicant details</h2>
              <p className="mt-1 text-xs text-ink-500">
                Submitted with the seller verification form. Handle as personal data.
              </p>
              <dl className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                <DetailField label="Full name" value={detail.applicant.name ?? 'Not provided'} />
                <DetailField label="Phone" value={detail.applicant.phone ?? 'Not provided'} />
                <DetailField label="Email" value={detail.applicant.email ?? 'Not provided'} />
                <DetailField label="NID number" value={detail.applicant.nidNumber ?? 'Not provided'} mono />
                <DetailField label="Address" value={detail.applicant.address ?? 'Not provided'} />
              </dl>
            </Card>
          ) : null}

          <section aria-labelledby="kyc-documents-title">
            <h2 id="kyc-documents-title" className="text-lg font-semibold text-ink-900">Submitted documents</h2>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <DocumentImage
                label="Front of ID"
                url={detail.documents.front}
                slot="front"
                disabled={alreadyDecided || uploadingSlot !== null}
                uploading={uploadingSlot === 'front'}
                onUpload={(file) => void uploadDocument('front', file)}
              />
              <DocumentImage
                label="Back of ID"
                url={detail.documents.back}
                slot="back"
                disabled={alreadyDecided || uploadingSlot !== null}
                uploading={uploadingSlot === 'back'}
                onUpload={(file) => void uploadDocument('back', file)}
              />
              <DocumentImage
                label="Selfie"
                url={detail.documents.selfie}
                slot="selfie"
                disabled={alreadyDecided || uploadingSlot !== null}
                uploading={uploadingSlot === 'selfie'}
                onUpload={(file) => void uploadDocument('selfie', file)}
              />
              <Card className="overflow-hidden">
                <h3 className="border-b border-line px-4 py-3 text-sm font-medium text-ink-800">Liveness video</h3>
                {detail.documents.liveness ? (
                  <video
                    src={detail.documents.liveness}
                    controls
                    controlsList="nodownload"
                    draggable={false}
                    preload="metadata"
                    aria-label="Liveness video"
                    className="max-h-96 w-full bg-ink-950 object-contain"
                  />
                ) : (
                  <p className="p-4 text-sm text-ink-500">Liveness video not available.</p>
                )}
              </Card>
            </div>
          </section>

          <Card className="p-5">
            <h2 className="text-lg font-semibold text-ink-900">Review decision</h2>
            {alreadyDecided ? (
              <p className="mt-2 text-sm text-ink-600">
                This submission is {detail.status} and cannot be decided again.
              </p>
            ) : claimedByOther ? (
              <p className="mt-2 text-sm text-danger-600">
                Decisions are disabled while another reviewer holds an active claim.
              </p>
            ) : (
              <p className="mt-2 text-sm text-ink-600">Approve the submission or reject it with a required reason code.</p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <Button type="button" onClick={() => setDecision('approve')} disabled={!canDecide}>
                Approve KYC
              </Button>
              <Button type="button" variant="danger" onClick={() => setDecision('reject')} disabled={!canDecide}>
                Reject KYC
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      {decision ? (
        <ActionDialog
          title={decision === 'approve' ? 'Approve KYC submission' : 'Reject KYC submission'}
          description={
            decision === 'approve'
              ? 'Confirm that the submitted evidence passes review.'
              : 'Select the reason code that will be recorded for this rejection.'
          }
          onClose={() => {
            if (!submitting) {
              setDecision(null);
              setReasonCode('');
            }
          }}
        >
          <form className="space-y-4" onSubmit={submitDecision}>
            {decision === 'reject' ? (
              <div>
                <label htmlFor="kyc-reason-code" className="block text-sm font-medium text-ink-700">
                  Reason code
                </label>
                <select
                  id="kyc-reason-code"
                  required
                  value={reasonCode}
                  onChange={(event) => setReasonCode(event.target.value as ReasonCode | '')}
                  className="mt-1.5 w-full rounded-lg border border-ink-300 bg-surface px-3 py-2.5 text-base text-ink-900 focus:border-brand-600 focus:outline-none"
                >
                  <option value="">Select a reason</option>
                  {KYC_REASON_CODES.map((code) => (
                    <option key={code} value={code}>{code}</option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="secondary"
                disabled={submitting}
                onClick={() => {
                  setDecision(null);
                  setReasonCode('');
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={decision === 'reject' ? 'danger' : 'primary'}
                loading={submitting}
                disabled={!canDecide || (decision === 'reject' && !reasonCode)}
              >
                {decision === 'approve' ? 'Confirm approval' : 'Confirm rejection'}
              </Button>
            </div>
          </form>
        </ActionDialog>
      ) : null}
    </div>
  );
}

function DetailField({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</dt>
      <dd className={`mt-1 break-words text-sm text-ink-800 ${mono ? 'font-mono text-xs' : ''}`}>{value}</dd>
    </div>
  );
}

function DocumentImage({
  label,
  url,
  slot,
  disabled,
  uploading,
  onUpload,
}: {
  label: string;
  url: string | null;
  slot: DocumentSlot;
  disabled: boolean;
  uploading: boolean;
  onUpload: (file: File) => void;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h3 className="text-sm font-medium text-ink-800">{label}</h3>
        {disabled ? null : (
          <label className="cursor-pointer text-xs font-medium text-brand-700 hover:underline">
            {uploading ? 'Uploading…' : url ? 'Replace' : 'Upload'}
            <input
              id={`kyc-upload-${slot}`}
              type="file"
              accept="image/jpeg,image/png"
              className="hidden"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) onUpload(file);
              }}
            />
          </label>
        )}
      </div>
      {url ? (
        // Signed media URLs cannot use the configured image optimizer; render them directly without download links.
        <img src={url} alt={label} draggable={false} className="max-h-96 w-full bg-ink-100 object-contain" />
      ) : (
        <p className="p-4 text-sm text-ink-500">{label} not available.</p>
      )}
    </Card>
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
