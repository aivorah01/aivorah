import { Platform } from 'react-native';
import { USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { liveServiceUrl } from './cloudRun';

// Platform Admin microservice (aivorah-platform-admin-service) — the
// signed-in replacement for the monolith's static /admin/panel.html.
declare const __DEV__: boolean;

const LIVE_SERVICE = liveServiceUrl('aivorah-platform-admin-service', 'https://aivorah-platform-admin-service-9jj2.onrender.com');

// EXPO_PUBLIC_PLATFORM_ADMIN_URL points only the admin screens elsewhere (e.g. a
// locally running service) while every other service stays on live.
const OVERRIDE = process.env.EXPO_PUBLIC_PLATFORM_ADMIN_URL;

const PLATFORM_ADMIN_SERVER_URL =
  OVERRIDE || (USE_LOCAL_SERVICES ? localServiceUrl('aivorah-platform-admin-service') : LIVE_SERVICE);

export default PLATFORM_ADMIN_SERVER_URL;
