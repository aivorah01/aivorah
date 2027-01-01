import { LEGACY_ACCOUNT_BACKEND, USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { liveServiceUrl } from './cloudRun';

// Auth microservice base URL (aivorah-auth-service) — /user/sync, /user/role,
// /user/send-verification, /user/verify/:token, /user/check-verified,
// /user/send-password-reset. Deployed live on Render; web dev uses the local
// service port (default 4001, see aivorah-auth-service/index.js).
//
// 2026-09-18: migrated to a new Render account (aivorah-auth-service.onrender.com's
// account got suspended for billing). Temporary URL until the account's custom
// domain/naming is sorted out — Render appended a random suffix since the
// original name is still claimed by the suspended account.
export const LIVE_SERVICE = liveServiceUrl('aivorah-auth-service', 'https://aivorah-auth-service-1.onrender.com');

const AUTH_SERVER_URL =
  USE_LOCAL_SERVICES ? localServiceUrl('aivorah-auth-service') : (LEGACY_ACCOUNT_BACKEND ?? LIVE_SERVICE);

export default AUTH_SERVER_URL;
