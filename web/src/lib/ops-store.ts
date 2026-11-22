export type OpsRole = 'kycReviewer' | 'moderator' | 'seniorModerator' | 'superadmin';

export interface OpsStoredSession {
  token: string;
  operatorId: string;
  role: OpsRole;
  expiresAt: string;
}

/** Memory only: a reload or the 15-minute JWT expiry requires a fresh login. */
let session: OpsStoredSession | null = null;

export const opsStore = {
  getSession: (): OpsStoredSession | null => session,
  getToken: (): string | null => session?.token ?? null,
  setSession: (next: OpsStoredSession): void => {
    session = next;
  },
  clear: (): void => {
    session = null;
  },
};
