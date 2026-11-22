/** Shared enum labels mirrored from `@trust/shared/constants` (enums.ts). */
export const conditions = [
  { value: 'new', label: 'New', labelBn: 'নতুন' },
  { value: 'likeNew', label: 'Like new', labelBn: 'প্রায় নতুন' },
  { value: 'good', label: 'Good', labelBn: 'ভালো' },
  { value: 'refurbished', label: 'Refurbished', labelBn: 'রিফারবিশড' },
  { value: 'forParts', label: 'For parts', labelBn: 'পার্টসের জন্য' },
] as const;

export const paymentProviders = [
  { value: 'bkash', label: 'bKash' },
  { value: 'nagad', label: 'Nagad' },
] as const;

export const supportCategories = [
  { value: 'account', label: 'Account' },
  { value: 'kyc', label: 'KYC' },
  { value: 'payment', label: 'Payment' },
  { value: 'listing', label: 'Listing' },
  { value: 'safety', label: 'Safety' },
  { value: 'other', label: 'Other' },
] as const;
