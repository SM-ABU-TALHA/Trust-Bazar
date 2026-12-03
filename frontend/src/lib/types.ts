/** Public API shapes used by the storefront (see API_spec.md §3). */

export interface ListingCard {
  id: string;
  title: string;
  price: number;
  condition: string;
  district: string | null;
  heroMediaUrl: string | null;
  boosted: boolean;
  createdAt: string | null;
}

export interface ListingMedia {
  id: string;
  url: string | null;
  width: number | null;
  height: number | null;
}

export interface ListingDetail {
  id: string;
  title: string;
  description: string;
  price: number;
  condition: string;
  status: string;
  categoryId: string;
  district: string | null;
  geo: { type: 'Point'; coordinates: [number, number] } | null;
  media: ListingMedia[];
  seller: {
    id: string;
    displayName: string | null;
    memberSince: string | null;
    verified: boolean;
  };
  stats: { views: number };
  boost: { active: boolean };
  aiScan: { status: string };
  expiresAt: string | null;
  createdAt: string | null;
}

export interface SearchResult {
  items: ListingCard[];
  page: number;
  limit: number;
  total: number;
  degraded: boolean;
}

export interface SearchParamsInput {
  q?: string;
  categoryId?: string;
  district?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: string;
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'date_desc';
  page?: number;
  limit?: number;
}

export interface PriceBaseline {
  p25: number | null;
  p50: number | null;
  p75: number | null;
  sampleSize: number;
  updatedAt: string | null;
}

/** Authenticated user (from `/me`). */
export interface User {
  id: string;
  phone: string;
  roles: string[];
  profile: {
    displayName: string | null;
    photoMediaId?: string | null;
    memberSince: string | null;
    sellerStats?: { activeListings: number; confirmedDeals: number; disputes90d: number } | null;
  };
  notificationPrefs?: {
    push: boolean;
    sms: boolean;
    digest: boolean;
    lang: 'bn' | 'en';
  };
  enforcement: {
    state: 'none' | 'warned' | 'suspended' | 'banned';
    reasonCode?: string | null;
    until?: string | null;
  };
  kyc?: {
    buyer?: { status: string } | null;
    seller?: { status: string } | null;
  } | null;
}

export interface Session {
  id: string;
  platform: string;
  issuedAt: string;
  lastUsedAt: string;
  current: boolean;
}

export interface FieldError {
  field: string;
  code: string;
  message?: string;
}

export interface ApiError {
  status: number;
  code: string;
  message: string;
  fields?: FieldError[];
  retryAfter?: number;
}

export interface MediaSignItem {
  mediaId: string;
  key: string;
  uploadUrl: string;
  expiresInSec: number;
}

export interface SellerListing {
  id: string;
  title: string;
  price: number;
  condition: string;
  status: string;
  views: number;
  boost: { active: boolean; until?: string | null };
  heroMediaUrl: string | null;
  createdAt: string;
  expiresAt: string | null;
  version: number;
}

export interface ThreadSummary {
  id: string;
  listingId: string;
  listing: { id: string; title: string; price: number; status: string } | null;
  otherParty: { id: string; displayName: string | null; photoMediaId: string | null };
  lastMessage: { body: string; senderId: string; createdAt: string | null } | null;
  unread: number;
  state: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ChatMessage {
  id: string;
  clientMsgId?: string;
  senderId: string;
  body: string;
  createdAt: string;
  kind: 'text' | 'offer' | 'system';
  offer?: { id: string; amount: number; status: string };
}

export interface Offer {
  id: string;
  amount: number;
  status: string;
  createdAt: string;
}

export interface BoostPackage {
  id: string;
  name: string;
  durationDays: number;
  price: number;
  description: string;
}

export interface PaymentInfo {
  id: string;
  state: string;
  amount: number;
  creditApplied: number;
  gatewayUrl?: string | null;
  receiptNo?: string | null;
  createdAt: string;
}

