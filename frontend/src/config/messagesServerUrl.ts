import { USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { Platform } from 'react-native';
import { liveServiceUrl } from './cloudRun';

// Messages backend base URL — routed to the standalone
// aivorah-messages-service microservice instead of the monolith.
//
// 2026-09-18: migrated to a new Render account (old account suspended for
// billing). Temporary URL — Render appended a random suffix since the
// original name is still claimed by the suspended account.
declare const __DEV__: boolean;

const LIVE_MESSAGES_BACKEND = liveServiceUrl('aivorah-messages-service', 'https://aivorah-messages-service-v1-olh5.onrender.com');

const MESSAGES_SERVER_URL =
  USE_LOCAL_SERVICES ? localServiceUrl('aivorah-messages-service') : LIVE_MESSAGES_BACKEND;

export default MESSAGES_SERVER_URL;
