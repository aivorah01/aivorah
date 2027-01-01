import { USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { Platform } from 'react-native';
import { liveServiceUrl } from './cloudRun';

// Parental Controls microservice (aivorah-parental-controls-service) -
// screen-time limits/weekly cap/allowed hours/break enforcer/subject filter,
// extracted from the ai-mentor monolith's routes/parent.js (2026-09-03).
// Web dev uses the local service port; everything else uses the live
// deployment.
declare const __DEV__: boolean;

const LIVE_SERVICE = liveServiceUrl('aivorah-parental-controls-service', 'https://aivorah-parental-controls-service-9p05.onrender.com');

// EXPO_PUBLIC_PARENTAL_CONTROLS_URL points only this service elsewhere (e.g. a local copy).
const OVERRIDE = process.env.EXPO_PUBLIC_PARENTAL_CONTROLS_URL;

const PARENTAL_CONTROLS_SERVER_URL =
  OVERRIDE || (USE_LOCAL_SERVICES ? localServiceUrl('aivorah-parental-controls-service') : LIVE_SERVICE);

export default PARENTAL_CONTROLS_SERVER_URL;
