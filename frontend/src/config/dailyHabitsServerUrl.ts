import { USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { Platform } from 'react-native';
import { liveServiceUrl } from './cloudRun';

// Daily Habits backend base URL — routed to the standalone
// aivorah-daily-habits-service microservice, deployed live on Render.
// - Web (local dev): the microservice's local port.
// - Everything else (web prod, native): the live Render URL.
//
// 2026-09-18: migrated to a new Render account (old account suspended for
// billing). Temporary URL — Render appended a random suffix since the
// original name is still claimed by the suspended account.
declare const __DEV__: boolean;

const LIVE_SERVICE = liveServiceUrl('aivorah-daily-habits-service', 'https://aivorah-daily-habits-service-maj1.onrender.com');

const DAILY_HABITS_SERVER_URL =
  USE_LOCAL_SERVICES ? localServiceUrl('aivorah-daily-habits-service') : LIVE_SERVICE;

export default DAILY_HABITS_SERVER_URL;
