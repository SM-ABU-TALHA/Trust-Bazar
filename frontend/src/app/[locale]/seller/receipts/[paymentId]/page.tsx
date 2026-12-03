import { setRequestLocale } from 'next-intl/server';
import { getTranslations } from 'next-intl/server';
import { requireUser } from '@/lib/auth';
import { serverApiFetch } from '@/lib/server-api';
import { Card, CardBody } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ReceiptDownload } from '@/components/seller/receipt-download';
import { formatBdt, formatDate, type Locale } from '@/lib/format';
import type { PaymentInfo } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function SellerReceiptPage({
  params,
}: {
  params: Promise<{ locale: string; paymentId: string }>;
}) {
  const { locale, paymentId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'seller' });
  const activeLocale = locale as Locale;

  await requireUser();

  let payment: PaymentInfo | null = null;
  try {
    payment = await serverApiFetch<PaymentInfo>(`/payments/${encodeURIComponent(paymentId)}`);
  } catch {
    payment = null;
  }

  if (!payment) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState title={t('noReceipt')} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">{t('receiptTitle')}</h1>

      <Card>
        <CardBody className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-ink-500">{t('paymentId')}</p>
              <p className="font-mono text-sm text-ink-900">{payment.id}</p>
            </div>
            <Badge variant={payment.state === 'success' ? 'success' : 'neutral'}>
              {payment.state}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-line pt-4">
            <div>
              <p className="text-xs text-ink-500">{t('formPrice')}</p>
              <p className="text-lg font-semibold text-ink-900">
                {formatBdt(payment.amount, activeLocale)}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-500">{t('credits')}</p>
              <p className="text-lg font-semibold text-ink-900">
                {formatBdt(payment.creditApplied, activeLocale)}
              </p>
            </div>
          </div>

          <div className="border-t border-line pt-4">
            <p className="text-xs text-ink-500">{t('createdAt')}</p>
            <p className="text-sm text-ink-900">
              {formatDate(payment.createdAt, activeLocale)}
            </p>
          </div>

          {payment.receiptNo ? (
            <div>
              <p className="text-xs text-ink-500">{t('receiptTitle')}</p>
              <p className="font-mono text-sm text-ink-900">{payment.receiptNo}</p>
            </div>
          ) : null}

          <div className="border-t border-line pt-4">
            <ReceiptDownload paymentId={payment.id} />
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
