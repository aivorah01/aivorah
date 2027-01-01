import { USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { Platform } from 'react-native';
import { liveServiceUrl } from './cloudRun';

// Help Center microservice base URL (aivorah-help-center-service), deployed
// live on Render.
// - Web (local dev): local help-center microservice.
// - Everything else: the live Render URL.
//
// 2026-09-18: migrated to a new Render account (old account suspended for
// billing). Temporary URL — Render appended a random suffix since the
// original name is still claimed by the suspended account.
declare const __DEV__: boolean;

const LIVE_SERVICE = liveServiceUrl('aivorah-help-center-service', 'https://aivorah-help-center-service-p4y2.onrender.com');

const HELP_SERVICE_URL =
  USE_LOCAL_SERVICES ? localServiceUrl('aivorah-help-center-service') : LIVE_SERVICE;

export default HELP_SERVICE_URL;
