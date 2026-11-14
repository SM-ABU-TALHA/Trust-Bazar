import { setRequestLocale } from 'next-intl/server';
import { requireUser } from '@/lib/auth';
import { DeleteAccountForm } from '@/components/account/delete-account-form';

export const dynamic = 'force-dynamic';

export default async function DeleteAccountPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <DeleteAccountForm phone={user.phone} />
    </div>
  );
}
