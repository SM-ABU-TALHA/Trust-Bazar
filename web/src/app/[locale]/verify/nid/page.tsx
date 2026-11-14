import { setRequestLocale } from 'next-intl/server';
import { requireUser } from '@/lib/auth';
import { BuyerKycForm } from '@/components/kyc/buyer-kyc-form';

export const dynamic = 'force-dynamic';

export default async function VerifyNidPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <BuyerKycForm />
    </div>
  );
}
