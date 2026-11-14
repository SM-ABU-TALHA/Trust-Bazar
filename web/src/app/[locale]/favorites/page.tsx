import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { requireUser, serverFetch } from '@/lib/auth';
import { ListingGrid } from '@/components/listings/listing-grid';
import { buttonClass } from '@/components/ui/button';
import type { Locale } from '@/lib/format';
import type { ListingCard } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function FavoritesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser();

  const t = await getTranslations({ locale });
  const activeLocale = locale as Locale;

  const data = await serverFetch<{ items: ListingCard[] }>('/me/favorites?page=1&limit=20');
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{t('account.meTitle')}</h1>
        <p className="text-sm text-ink-600">{t('login.why2')}</p>
      </header>

      <ListingGrid
        items={items}
        locale={activeLocale}
        favorited
        emptyTitle={t('states.emptyTitle')}
        emptyBody={t('states.emptyBody')}
        emptyAction={
          <Link href="/search" className={buttonClass({ variant: 'secondary', size: 'sm' })}>
            {t('search.heading')}
          </Link>
        }
      />
    </div>
  );
}
