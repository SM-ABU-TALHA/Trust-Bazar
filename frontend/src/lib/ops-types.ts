export interface KycQueueItem {
  id: string;
  userId: string;
  scope: 'seller' | 'buyer';
  attempt: number;
  status: string;
  ageHours: number;
  createdAt: string | null;
  slaDue: string | null;
  claimedBy: string | null;
  lockUntil: string | null;
}

export interface KycDetail {
  id: string;
  userId: string;
  scope: 'seller' | 'buyer';
  attempt: number;
  status: string;
  reasonCode: string | null;
  claimedBy: string | null;
  lockUntil: string | null;
  createdAt: string | null;
  slaDue: string | null;
  documents: {
    front: string | null;
    back: string | null;
    selfie: string | null;
    liveness: string | null;
  };
  /** Decrypted seller-form details; null for media-only (mobile) submissions. */
  applicant: {
    name: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    nidNumber: string | null;
  } | null;
}

export interface PendingBan {
  proposedBy: string | null;
  reasonCode: string | null;
  proposedAt: string | null;
}

export interface ModerationCase {
  id: string;
  source: string;
  status: string;
  createdAt: string | null;
  action: string | null;
  reasonCode: string | null;
  pendingBan: PendingBan | null;
  slaDue: string;
  slaState: string;
  claimedBy: string | null;
  lockUntil: string | null;
  snapshot: unknown;
}

export interface ModerationActionResult {
  status: 'pending_second_approval' | 'ban_applied' | 'closed';
}

export interface AppealItem {
  id: string;
  userId: string;
  type: 'kyc' | 'enforcement' | 'delisting';
  body: string;
  status: string;
  outcome: 'uphold' | 'reverse' | null;
  resolution: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string | null;
  slaDue: string;
  slaState: string;
}

export interface SupportMessage {
  id: string;
  authorType: 'user' | 'operator' | string;
  body: string;
  at: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  subject: string;
  status: 'open' | 'pending' | 'resolved' | 'closed' | string;
  messages: SupportMessage[];
  createdAt: string | null;
  lastReplyAt: string | null;
  slaDue: string;
}

export interface AuditEvent {
  _id: string;
  seq: number;
  actor: 'user' | 'operator' | 'system';
  actorId: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  before: unknown;
  after: unknown;
  prevHash: string;
  hash: string;
  at: string;
}

export interface BoostPackage {
  id: string;
  name: string;
  durationDays: number;
  priceBdt: number;
  placement: 'category' | 'search' | 'home';
  active: boolean;
}

export interface ConfigValues {
  minVersion?: Record<string, string>;
  featureFlags?: Record<string, boolean>;
  geoLaunch?: string[];
  boostPackages?: BoostPackage[];
}
