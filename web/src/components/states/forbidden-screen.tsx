import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Card } from '@/components/ui/card';

/** Full-page forbidden state. Renders inside the page layout. */
export function ForbiddenScreen() {
  const t = useTranslations();
  return (
    <div className="mx-auto max-w-lg py-12">
      <Card className="p-8 text-center">
        <h1 className="text-xl font-semibold text-danger-700">{t('error.forbidden')}</h1>
        <p className="mt-2 text-sm text-ink-600">{t('error.generic')}</p>
        <Link
          href="/"
          className="mt-5 inline-block rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-800"
        >
          {t('states.notFoundCta')}
        </Link>
      </Card>
    </div>
  );
}
