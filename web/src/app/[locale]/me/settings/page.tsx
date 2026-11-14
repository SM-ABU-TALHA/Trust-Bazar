import { setRequestLocale } from 'next-intl/server';
import { requireUser, serverFetch } from '@/lib/auth';
import { SettingsForm } from '@/components/account/settings-form';
import type { Session } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();

  const sessions = await serverFetch<{ items: Session[] }>('/auth/sessions');

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <SettingsForm user={user} sessions={sessions?.items ?? []} />
    </div>
  );
}
