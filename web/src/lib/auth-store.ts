/**
 * In-memory store for the access token. Never persisted to storage — the refresh
 * token lives only in the httpOnly `tb_refresh` cookie issued by the backend.
 */
type TokenListener = (token: string | null) => void;

let token: string | null = null;
const listeners = new Set<TokenListener>();

export const authStore = {
  getToken: (): string | null => token,
  setToken: (next: string | null): void => {
    token = next;
    listeners.forEach((l) => l(next));
  },
  subscribe: (listener: TokenListener): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
