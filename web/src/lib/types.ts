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
    memberSince: string | null;
    sellerStats?: { activeListings: number; confirmedDeals: number; disputes90d: number } | null;
  };
  enforcement: {
    state: 'none' | 'warned' | 'suspended' | 'banned';
    reason?: string | null;
    suspendedUntil?: string | null;
    bannedAt?: string | null;
  };
  kyc?: {
    buyer?: { status: string } | null;
    seller?: { status: string } | null;
  } | null;
}

export interface Session {
  id: string;
  deviceFp: string;
  platform: string;
  createdAt: string;
  isCurrent: boolean;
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
  id: string;
  putUrl: string;
  expires: string;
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
  listingTitle: string;
  listingHeroUrl: string | null;
  otherPartyId: string;
  otherPartyName: string | null;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unread: number;
  sold: boolean;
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

