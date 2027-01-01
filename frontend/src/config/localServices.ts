import { Platform } from 'react-native';

declare const __DEV__: boolean;

// Web dev talks to the LIVE services by default (most features need several
// services running at once). Set EXPO_PUBLIC_USE_LOCAL_SERVICES=1 before
// `expo start` to point every *ServerUrl at the local backend instead
// (backend/server.js, `npm start` in backend/, port 4000).
export const USE_LOCAL_SERVICES =
  Platform.OS === 'web' && __DEV__ && process.env.EXPO_PUBLIC_USE_LOCAL_SERVICES === '1';

const LOCAL_BACKEND = 'http://localhost:4000';

/** A service's path on the local backend: 'aivorah-auth-service' → http://localhost:4000/auth (same paths as Cloud Run). */
export function localServiceUrl(service: string): string {
  return `${LOCAL_BACKEND}/${service.replace(/^aivorah-|-service$/g, '')}`;
}

// Opt in on local web when the Render account services are unavailable.
export const LEGACY_ACCOUNT_BACKEND =
  Platform.OS === 'web' && __DEV__ && !USE_LOCAL_SERVICES &&
  process.env.EXPO_PUBLIC_USE_LEGACY_ACCOUNT_BACKEND === '1'
    ? 'https://aivorah.ai'
    : undefined;
