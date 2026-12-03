import { setRequestLocale } from 'next-intl/server';
import { getTranslations } from 'next-intl/server';
import { requireUser } from '@/lib/auth';
import { serverApiFetch } from '@/lib/server-api';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { formatBdt, formatDate, type Locale } from '@/lib/format';

export const dynamic = 'force-dynamic';

interface CreditHistoryItem {
  id: string;
  amount: number;
  kind: 'in' | 'out';
  reason: string | null;
  createdAt: string;
}

interface CreditsResponse {
  balance: number;
  history?: CreditHistoryItem[];
}

export default async function SellerCreditsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'seller' });
  const activeLocale = locale as Locale;

  await requireUser();

  const credits = await serverApiFetch<CreditsResponse>('/me/credits');

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">{t('credits')}</h1>

      <Card className="p-6">
        <p className="text-sm text-ink-500">{t('balanceLabel')}</p>
        <p className="mt-1 text-4xl font-semibold text-brand-800">
          {formatBdt(credits.balance, activeLocale)}
        </p>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">{t('historyTitle')}</h2>
        </CardHeader>
        <CardBody>
          {!credits.history || credits.history.length === 0 ? (
            <EmptyState title={t('noHistory')} />
          ) : (
            <ul className="divide-y divide-line">
              {credits.history.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-ink-900">
                      {item.kind === 'in' ? t('creditIn') : t('creditOut')}
                    </p>
                    {item.reason ? (
                      <p className="text-xs text-ink-500">{item.reason}</p>
                    ) : null}
                    {item.createdAt ? (
                      <p className="text-xs text-ink-400">
                        {formatDate(item.createdAt, activeLocale)}
                      </p>
                    ) : null}
                  </div>
                  <Badge variant={item.kind === 'in' ? 'success' : 'danger'}>
                    {item.kind === 'in' ? '+' : '−'}
                    {formatBdt(Math.abs(item.amount), activeLocale)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
