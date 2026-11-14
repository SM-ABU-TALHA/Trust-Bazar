import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getServerUser } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import type { Locale } from '@/lib/format';
import { buildMetadata } from '@/lib/seo';
import { Card } from '@/components/ui/card';
import { AppealForm } from '@/components/enforcement/appeal-form';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'enforcement' });
  return buildMetadata({
    locale: locale as Locale,
    path: '/restricted',
    title: t('title'),
    description: t('title'),
    noindex: true,
  });
}

export default async function RestrictedPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getServerUser();
  if (!user) redirect('/login');

  const t = await getTranslations({ locale, namespace: 'enforcement' });
  const loc = locale as Locale;

  const { state } = user.enforcement;
  if (state === 'none') redirect('/');

  const suspendedUntilLabel = user.enforcement.suspendedUntil
    ? formatDate(user.enforcement.suspendedUntil, loc)
    : null;

  const canAppeal = state === 'suspended' || state === 'banned';

  return (
    <div className="mx-auto max-w-2xl py-8">
      <Card className="p-6">
        <h1 className="text-2xl font-semibold text-danger-700">{t('title')}</h1>
        <div className="mt-5">
          <AppealForm
            state={state}
            reason={user.enforcement.reason}
            suspendedUntilLabel={suspendedUntilLabel}
            canAppeal={canAppeal}
          />
        </div>
      </Card>
    </div>
  );
}
