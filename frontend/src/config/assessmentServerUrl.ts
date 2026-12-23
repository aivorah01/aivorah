import { USE_LOCAL_SERVICES } from './localServices';
import { liveServiceUrl } from './cloudRun';

// Assessment Engine (backend/assessment-service). It exists only on the Cloud
// Run server, so there is no Render address to fall back to.
const LIVE_SERVICE = liveServiceUrl('aivorah-assessment-service', 'https://aivorah-backend-345426001727.asia-south1.run.app/assessment');

// EXPO_PUBLIC_ASSESSMENT_URL points only this feature elsewhere (e.g. a locally running service).
const ASSESSMENT_SERVER_URL =
  process.env.EXPO_PUBLIC_ASSESSMENT_URL || (USE_LOCAL_SERVICES ? 'http://localhost:3025' : LIVE_SERVICE);

export default ASSESSMENT_SERVER_URL;
