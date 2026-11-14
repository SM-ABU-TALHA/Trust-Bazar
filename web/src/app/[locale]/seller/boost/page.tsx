import { setRequestLocale } from 'next-intl/server';
import { requireUser } from '@/lib/auth';
import { serverApiFetch } from '@/lib/server-api';
import { BoostCheckoutClient } from '@/components/seller/boost-checkout';
import type { Locale } from '@/lib/format';
import type { BoostPackage, SellerListing } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface CreditsResponse {
  balance: number;
}

export default async function SellerBoostPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser();

  const [packages, listings, credits] = await Promise.all([
    serverApiFetch<BoostPackage[]>('/boost/packages'),
    serverApiFetch<SellerListing[]>('/me/listings?limit=100'),
    serverApiFetch<CreditsResponse>('/me/credits'),
  ]);

  return (
    <BoostCheckoutClient
      packages={packages}
      listings={listings}
      balance={credits.balance}
      locale={locale as Locale}
    />
  );
}
