import { setRequestLocale } from 'next-intl/server';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { requireUser } from '@/lib/auth';
import { serverApiFetch } from '@/lib/server-api';
import { buttonClass } from '@/components/ui/button';
import { ListingsTable } from '@/components/seller/listings-table';
import type { Locale } from '@/lib/format';
import type { SellerListing } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function SellerListingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'seller' });

  await requireUser();

  const { items: listings } = await serverApiFetch<{ items: SellerListing[] }>(
    '/me/listings?limit=100',
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('listingsTitle')}</h1>
        <Link href="/seller/listings/new" className={buttonClass()}>
          {t('newListing')}
        </Link>
      </div>
      <ListingsTable listings={listings} locale={locale as Locale} />
    </div>
  );
}
