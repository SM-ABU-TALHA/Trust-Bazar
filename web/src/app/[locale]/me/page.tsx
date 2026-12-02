import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { requireUser } from '@/lib/auth';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { buttonClass } from '@/components/ui/button';
import { formatMonthYear, type Locale } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function MePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();

  const t = await getTranslations({ locale });
  const activeLocale = locale as Locale;
  const memberSince = formatMonthYear(user.profile.memberSince, activeLocale);
  const isSeller = user.roles.includes('seller');
  const stats = user.profile.sellerStats;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-700 text-xl font-semibold text-white">
          {(user.profile.displayName ?? user.phone).slice(0, 2).toUpperCase()}
        </div>
        <div>
          <h1 className="text-2xl font-semibold">
            {user.profile.displayName ?? t('account.meTitle')}
          </h1>
          <p className="text-sm text-ink-500">{user.phone}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {isSeller ? <Badge variant="brand">{t('seller.dashboardTitle')}</Badge> : null}
            {user.kyc?.buyer?.status === 'approved' ? (
              <Badge variant="success">{t('common.verified')}</Badge>
            ) : null}
          </div>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4 text-center">
          <p className="text-2xl font-semibold text-brand-800">
            {stats?.activeListings ?? 0}
          </p>
          <p className="text-xs text-ink-500">{t('seller.statsActive')}</p>
        </Card>
        <Card className="p-4 text-center">
          <p className="text-2xl font-semibold text-brand-800">
            {stats?.confirmedDeals ?? 0}
          </p>
          <p className="text-xs text-ink-500">{t('seller.statsSold')}</p>
        </Card>
        <Card className="p-4 text-center">
          <p className="text-2xl font-semibold text-brand-800">
            {stats?.disputes90d ?? 0}
          </p>
          <p className="text-xs text-ink-500">{t('seller.statsViews')}</p>
        </Card>
      </div>

      <Card className="space-y-3 p-4 text-sm text-ink-600">
        <p>
          {t('listing.memberSince', { date: memberSince ?? t('common.na') })}
        </p>
        <p>
          {t('auth.profile')}: {user.profile.displayName ?? t('common.na')}
        </p>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Link href="/me/settings" className={buttonClass({ variant: 'secondary' })}>
          {t('auth.settings')}
        </Link>
        <Link href="/chat" className={buttonClass({ variant: 'secondary' })}>
          {t('chat.inboxTitle')}
        </Link>
        <Link href="/favorites" className={buttonClass({ variant: 'secondary' })}>
          {t('login.why2')}
        </Link>
        <Link href="/saved-searches" className={buttonClass({ variant: 'secondary' })}>
          {t('search.heading')}
        </Link>
        {isSeller ? (
          <Link href="/seller" className={buttonClass({ variant: 'primary' })}>
            {t('seller.dashboardTitle')}
          </Link>
        ) : (
          <Link href="/verify/seller" className={buttonClass({ variant: 'primary' })}>
            {t('seller.becomeSellerCta')}
          </Link>
        )}
        <Link href="/me/delete" className={buttonClass({ variant: 'ghost' })}>
          {t('account.deleteTitle')}
        </Link>
      </div>
    </div>
  );
}
