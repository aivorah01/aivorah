import { authHeader } from './authHeader';

// JSON headers plus the signed-in user's Firebase token when there is one.
// Used for profile saves that change a teacher's subjects (the profile service
// only accepts a teaches change from that teacher, signed in).
export async function signedInJsonHeaders(): Promise<Record<string, string>> {
  try {
    return { 'Content-Type': 'application/json', ...(await authHeader()) };
  } catch {
    return { 'Content-Type': 'application/json' };
  }
}
