// Adds the signed-in user's Firebase ID token to every request to our own services.
// Never blocks a request: no user, a slow Firebase restore or a token error just sends it unchanged.

import { isOwnCloudRunUrl } from '../config/cloudRun';
import { LEGACY_ACCOUNT_BACKEND } from '../config/localServices';

const OWN_SERVICE = /^(https:\/\/aivorah-[a-z0-9-]+\.onrender\.com|http:\/\/localhost:\d+)(\/|$)/i;
const RESTORE_WAIT_MS = 3000;
// On a slow connection restoring the saved sign-in takes longer than that. The request has then gone out unsigned and
// the server refused it (401, nothing was done), so it is sent once more as soon as the sign-in is there.
const LATE_RESTORE_WAIT_MS = 20000;

type TokenSource = { currentUser: { getIdToken(): Promise<string> } | null; authStateReady?: () => Promise<void> };

export function isOwnServiceUrl(url: string): boolean {
  return OWN_SERVICE.test(url) || isOwnCloudRunUrl(url) ||
    (LEGACY_ACCOUNT_BACKEND !== undefined && url.startsWith(`${LEGACY_ACCOUNT_BACKEND}/user/`));
}

async function currentToken(auth: TokenSource, waitMs = RESTORE_WAIT_MS): Promise<string | null> {
  try {
    if (auth.authStateReady) {
      await Promise.race([auth.authStateReady(), new Promise((r) => setTimeout(r, waitMs))]);
    }
    return (await auth.currentUser?.getIdToken()) ?? null;
  } catch {
    return null;
  }
}

export function withAuthToken(baseFetch: typeof fetch, getAuth: () => TokenSource): typeof fetch {
  const wrapped = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    if (!isOwnServiceUrl(url)) return baseFetch(input, init);

    const headers = new Headers(typeof input === 'object' && 'headers' in input ? (input as Request).headers : undefined);
    new Headers(init?.headers).forEach((v, k) => headers.set(k, v));
    if (headers.has('authorization')) return baseFetch(input, init);

    const token = await currentToken(getAuth());
    if (!token) {
      const response = await baseFetch(input, init);
      const canRepeat = typeof input === 'string' || input instanceof URL;
      const late = response.status === 401 && canRepeat ? await currentToken(getAuth(), LATE_RESTORE_WAIT_MS) : null;
      if (!late) return response;
      headers.set('Authorization', `Bearer ${late}`);
      return baseFetch(input, { ...init, headers });
    }
    headers.set('Authorization', `Bearer ${token}`);
    return baseFetch(input, { ...init, headers });
  };
  return wrapped as typeof fetch;
}

let installed = false;
export function installAuthFetch(): void {
  if (installed || typeof globalThis.fetch !== 'function') return;
  installed = true;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazy so Firebase loads after app start
  const getAuth = () => require('../config/firebase').auth as TokenSource;
  globalThis.fetch = withAuthToken(globalThis.fetch.bind(globalThis), getAuth);
}
