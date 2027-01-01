import { USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { liveServiceUrl } from './cloudRun';

// Attendance microservice (aivorah-attendance-service).
const LIVE_SERVICE = liveServiceUrl('aivorah-attendance-service', 'https://aivorah-attendance-service-2.onrender.com');

// Local web dev uses the live service like every other config; set
// EXPO_PUBLIC_USE_LOCAL_SERVICES=1 to use the local backend instead.
const ATTENDANCE_SERVER_URL =
  process.env.EXPO_PUBLIC_ATTENDANCE_URL || (USE_LOCAL_SERVICES ? localServiceUrl('aivorah-attendance-service') : LIVE_SERVICE);

export default ATTENDANCE_SERVER_URL;
