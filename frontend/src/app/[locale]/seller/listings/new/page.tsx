import { setRequestLocale } from 'next-intl/server';
import { requireUser } from '@/lib/auth';
import { CATEGORY_SEED, categoryName } from '@/lib/categories';
import { categoryObjectId } from '@/lib/category-id';
import { ListingForm } from '@/components/seller/listing-form';
import type { Locale } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function NewListingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser();

  const activeLocale = locale as Locale;
  const categoryOptions = CATEGORY_SEED.map((category) => ({
    slug: category.slug,
    label: categoryName(category, activeLocale),
    categoryId: categoryObjectId(category.slug),
  }));

  return <ListingForm mode="create" locale={activeLocale} categoryOptions={categoryOptions} />;
}
