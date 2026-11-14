import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { serverApiFetch } from '@/lib/server-api';
import { CATEGORY_SEED, categoryName } from '@/lib/categories';
import { categoryObjectId } from '@/lib/category-id';
import { ListingForm } from '@/components/seller/listing-form';
import type { Locale } from '@/lib/format';
import type { ListingDetail, ListingMedia } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface EditableListing extends ListingDetail {
  version: number;
}

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  await requireUser();

  const activeLocale = locale as Locale;

  let listing: EditableListing;
  try {
    listing = await serverApiFetch<EditableListing>(`/listings/${encodeURIComponent(id)}`);
  } catch {
    notFound();
  }

  if (!listing) notFound();

  const categoryOptions = CATEGORY_SEED.map((category) => ({
    slug: category.slug,
    label: categoryName(category, activeLocale),
    categoryId: categoryObjectId(category.slug),
  }));

  const initial = {
    id: listing.id,
    version: listing.version,
    title: listing.title,
    description: listing.description,
    price: listing.price,
    condition: listing.condition,
    categoryId: listing.categoryId,
    district: listing.district,
    geo: listing.geo,
    media: listing.media as ListingMedia[],
  };

  return (
    <ListingForm
      mode="edit"
      locale={activeLocale}
      categoryOptions={categoryOptions}
      initial={initial}
    />
  );
}
