// Switch between the Render and Google Cloud Run backends without editing code.
//
// On Cloud Run the whole backend is one server (backend/server.js), and each
// service has its own path on it:
//   https://aivorah-backend-<project-number>.<region>.run.app/auth/...
// So one build-time setting moves everything at once:
// - EXPO_PUBLIC_GCP_PROJECT_NUMBER set (Vercel project env var / EAS env var):
//   every *ServerUrl uses its path on the Cloud Run server.
// - Unset: the Render address each config file passes in stays in use, so
//   removing the variable and redeploying is the rollback.
// EXPO_PUBLIC_GCP_REGION defaults to asia-south1 (Mumbai), the region the
// deploy script uses (docs/handover/03-runbooks/cloud-run/).
// Expo only inlines EXPO_PUBLIC_* values written out in full like this.
const PROJECT_NUMBER = (process.env.EXPO_PUBLIC_GCP_PROJECT_NUMBER || '').trim();
const REGION = (process.env.EXPO_PUBLIC_GCP_REGION || '').trim().toLowerCase() || 'asia-south1';

export const USE_CLOUD_RUN = /^\d+$/.test(PROJECT_NUMBER) && /^[a-z0-9-]+$/.test(REGION);
const BACKEND = `https://aivorah-backend-${PROJECT_NUMBER}.${REGION}.run.app`;

/** The live address of a backend service: its path on the Cloud Run server when configured, otherwise Render. */
export function liveServiceUrl(service: string, renderUrl: string): string {
  return USE_CLOUD_RUN ? `${BACKEND}/${service.replace(/^aivorah-|-service$/g, '')}` : renderUrl;
}

/** True for a URL on our own Cloud Run server (used to decide who gets the sign-in token). */
export function isOwnCloudRunUrl(url: string): boolean {
  return USE_CLOUD_RUN && (url === BACKEND || url.startsWith(`${BACKEND}/`));
}
