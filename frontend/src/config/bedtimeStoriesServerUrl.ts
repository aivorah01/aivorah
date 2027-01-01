import { USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { Platform } from 'react-native';
import { liveServiceUrl } from './cloudRun';

// Bedtime Stories backend base URL — routed to the standalone
// aivorah-bedtime-stories-service microservice, deployed live on Render.
// - Web (local dev): the microservice's local port.
// - Everything else (web prod, native): the live Render URL.
//
// 2026-09-18: migrated to a new Render account (old account suspended for
// billing). Temporary URL — Render appended a random suffix since the
// original name is still claimed by the suspended account.
declare const __DEV__: boolean;

const LIVE_SERVICE = liveServiceUrl('aivorah-bedtime-stories-service', 'https://aivorah-bedtime-stories-service-1.onrender.com');

const BEDTIME_STORIES_SERVER_URL =
  USE_LOCAL_SERVICES ? localServiceUrl('aivorah-bedtime-stories-service') : LIVE_SERVICE;

export default BEDTIME_STORIES_SERVER_URL;
