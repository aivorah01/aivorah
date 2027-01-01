import { USE_LOCAL_SERVICES, localServiceUrl } from './localServices';
import { Platform } from 'react-native';
import { liveServiceUrl } from './cloudRun';

// Teacher Dashboard microservice (aivorah-teacher-dashboard-service) —
// student list / insights / recent-activity, extracted from the ai-mentor
// monolith's routes/student.js (2026-08-24). Web dev uses the local service
// port; everything else uses the live deployment.
//
// 2026-09-18: migrated to a new Render account (old account suspended for
// billing). Temporary URL — Render appended a random suffix since the
// original name is still claimed by the suspended account.
declare const __DEV__: boolean;

const LIVE_SERVICE = liveServiceUrl('aivorah-teacher-dashboard-service', 'https://aivorah-teacher-dashboard-service-6lu3.onrender.com');

const TEACHER_DASHBOARD_SERVER_URL =
  USE_LOCAL_SERVICES ? localServiceUrl('aivorah-teacher-dashboard-service') : LIVE_SERVICE;

export default TEACHER_DASHBOARD_SERVER_URL;
