/** Public API shapes used by the mobile client (mirrors API_spec.md §3–§10). */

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
  media: ListingMedia[];
  seller: {
    id: string;
    displayName: string | null;
    memberSince: string | null;
    verified: boolean;
  };
  stats: { views: number };
  boost: { active: boolean };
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

export interface User {
  id: string;
  phone: string;
  roles: string[];
  profile: {
    displayName: string | null;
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

export interface NotificationItem {
  id: string;
  type: string;
  title?: string | null;
  body: string;
  read: boolean;
  createdAt: string | null;
  data?: Record<string, string> | null;
}

export interface SupportTicket {
  id: string;
  category: string;
  subject: string;
  status: string;
  slaDue?: string | null;
  createdAt: string | null;
  lastMessage?: string | null;
}

export interface SupportTicketDetail extends SupportTicket {
  messages: { id: string; authorType: string; body: string; createdAt: string | null }[];
}

export interface PlatformConfig {
  apiVersion: string;
  minVersion: { web?: string; android?: string; ios?: string };
  featureFlags: Record<string, boolean>;
  geoLaunch: string[];
  serverTime: string;
}

export interface MediaSignItem {
  mediaId: string;
  key: string;
  uploadUrl: string;
  expiresInSec: number;
}
