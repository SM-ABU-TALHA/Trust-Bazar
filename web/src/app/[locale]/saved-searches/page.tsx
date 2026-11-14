import { setRequestLocale } from 'next-intl/server';
import { requireUser } from '@/lib/auth';
import { SavedSearchesList } from '@/components/account/saved-searches-list';

export const dynamic = 'force-dynamic';

export default async function SavedSearchesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <SavedSearchesList />
    </div>
  );
}
