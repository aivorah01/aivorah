// Switch between the Render and Google Cloud Run backends without editing code.
//
// Cloud Run gives every service a fixed address built from its name and the
// Google Cloud project's number:
//   https://<service-name>-<project-number>.<region>.run.app
// So one build-time setting moves all services at once:
// - EXPO_PUBLIC_GCP_PROJECT_NUMBER set (Vercel project env var / EAS env var):
//   every *ServerUrl uses its Cloud Run address.
// - Unset: the Render address each config file passes in stays in use, so
//   removing the variable and redeploying is the rollback.
// EXPO_PUBLIC_GCP_REGION defaults to asia-south1 (Mumbai), the region the
// deploy script uses (aivorah-handover/03-runbooks/cloud-run/).
// Expo only inlines EXPO_PUBLIC_* values written out in full like this.
const PROJECT_NUMBER = (process.env.EXPO_PUBLIC_GCP_PROJECT_NUMBER || '').trim();
const REGION = (process.env.EXPO_PUBLIC_GCP_REGION || '').trim().toLowerCase() || 'asia-south1';

export const USE_CLOUD_RUN = /^\d+$/.test(PROJECT_NUMBER) && /^[a-z0-9-]+$/.test(REGION);

/** The live address of a backend service: Cloud Run when configured, otherwise Render. */
export function liveServiceUrl(cloudRunService: string, renderUrl: string): string {
  return USE_CLOUD_RUN ? `https://${cloudRunService}-${PROJECT_NUMBER}.${REGION}.run.app` : renderUrl;
}

// Only services in OUR project and region: anyone can name a Cloud Run
// service "aivorah-…" in their own project, so the project number is the check.
const OWN_CLOUD_RUN = USE_CLOUD_RUN
  ? new RegExp(`^https://aivorah-[a-z0-9-]+-${PROJECT_NUMBER}\\.${REGION}\\.run\\.app(/|$)`, 'i')
  : null;

/** True for a URL on one of our own Cloud Run services (used to decide who gets the sign-in token). */
export function isOwnCloudRunUrl(url: string): boolean {
  return OWN_CLOUD_RUN !== null && OWN_CLOUD_RUN.test(url);
}
