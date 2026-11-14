import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { requireUser } from '@/lib/auth';
import type { Locale } from '@/lib/format';
import { buildMetadata } from '@/lib/seo';
import { SupportPage } from '@/components/support/support-page';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'support' });
  return buildMetadata({
    locale: locale as Locale,
    path: '/support',
    title: t('title'),
    description: t('title'),
    noindex: true,
  });
}

export default async function SupportRoute({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser();

  return (
    <div className="mx-auto max-w-5xl">
      <SupportPage />
    </div>
  );
}
