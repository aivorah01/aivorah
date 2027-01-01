import { USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { Platform } from 'react-native';
import { liveServiceUrl } from './cloudRun';

// Schedule microservice base URL (aivorah-schedule-service). Deployed live on
// Render; web dev uses the local service port.
//
// 2026-09-18: migrated to a new Render account (old account suspended for
// billing). Temporary URL — Render appended a random suffix since the
// original name is still claimed by the suspended account.
declare const __DEV__: boolean;

// 2026-11-30: the live service is now aivorah-schedule-service-ieyx (the -ijj0 host returns 503).
const LIVE_SERVICE = liveServiceUrl('aivorah-schedule-service', 'https://aivorah-schedule-service-ieyx.onrender.com');

const SCHEDULE_SERVER_URL =
  USE_LOCAL_SERVICES ? localServiceUrl('aivorah-schedule-service') : LIVE_SERVICE;

export default SCHEDULE_SERVER_URL;
