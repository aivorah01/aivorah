import PROFILE_SERVER_URL from '../../../../config/profileServerUrl';
import AUTH_SERVER_URL from '../../../../config/authServerUrl';

// syncProfile hits aivorah-auth-service's /user/sync, the DB the app reads
// from on reload - the monolith's /user/profile writes to a different DB.
export async function syncProfile(patch: { email?: string; name?: string; location?: string }): Promise<void> {
  const res = await fetch(`${AUTH_SERVER_URL}/user/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.error || 'Failed to save');
  }
}

/** The Weekly Progress Report and Progress Nudges switches, read by messages-service. */
export async function saveUpdatePref(email: string, field: 'weeklyReport' | 'progressNudges', value: boolean): Promise<void> {
  const res = await fetch(`${PROFILE_SERVER_URL}/user/preferences`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, [field]: value }),
  });
  if (!res.ok) throw new Error('Failed to save');
}

export async function uploadPhoto(userEmail: string, base64: string, mimeType: string): Promise<string> {
  const res = await fetch(`${PROFILE_SERVER_URL}/user/upload-photo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userEmail, base64, mimeType }),
  });
  const data = await res.json();
  const url = data.photoUrl || data.url;
  if (!url) throw new Error(data.error || 'Could not upload photo.');
  return url;
}

export async function deleteAccount(email: string): Promise<void> {
  await fetch(`${AUTH_SERVER_URL}/user/delete-account`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
}
