import { CATEGORY_SEED, CONDITIONS, DISTRICTS } from '@trust/shared/constants';
import * as Crypto from 'expo-crypto';

export { CATEGORY_SEED, CONDITIONS };

export const TOP_CATEGORIES = CATEGORY_SEED.filter((category) => !category.parentSlug);

export const DISTRICT_NAMES = DISTRICTS.map((district) => district.name);

export function districtLabel(name: string): string {
  const district = DISTRICTS.find((item) => item.name === name);
  return district ? district.nameBn : name;
}

export function categoryLabel(category: { nameBn: string; nameEn: string }): string {
  return category.nameBn || category.nameEn;
}

/**
 * `categories._id` is `sha256(slug)` truncated to 24 hex chars (see
 * `backend/scripts/seed.ts`). Deriving it client-side avoids a new endpoint.
 */
export async function categoryObjectId(slug: string): Promise<string> {
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, slug);
  return digest.slice(0, 24);
}

export function findCategoryBySlug(slug: string) {
  return CATEGORY_SEED.find((category) => category.slug === slug) ?? null;
}
