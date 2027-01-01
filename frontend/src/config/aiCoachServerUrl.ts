import { USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { Platform } from 'react-native';
import { liveServiceUrl } from './cloudRun';

// AI Coach microservice base URL (aivorah-ai-coach-service). Deployed live on
// Render; web dev uses the local service port.
//
// 2026-09-18: migrated to a new Render account (old account suspended for
// billing). Temporary URL — Render appended a random suffix since the
// original name is still claimed by the suspended account.
declare const __DEV__: boolean;

const LIVE_SERVICE = liveServiceUrl('aivorah-ai-coach-service', 'https://aivorah-ai-coach-service-1.onrender.com');

const AI_COACH_SERVER_URL =
  USE_LOCAL_SERVICES ? localServiceUrl('aivorah-ai-coach-service') : LIVE_SERVICE;

export default AI_COACH_SERVER_URL;
