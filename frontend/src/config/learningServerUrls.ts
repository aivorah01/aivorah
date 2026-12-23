import { USE_LOCAL_SERVICES } from './localServices';
import { liveServiceUrl } from './cloudRun';

// The lesson engines (backend/teaching-service, content-service, engines-service).
// They exist only on the Cloud Run server, so there is no Render address.
const LIVE = 'https://aivorah-backend-345426001727.asia-south1.run.app';
const url = (service: string, port: number) => (USE_LOCAL_SERVICES ? `http://localhost:${port}` : liveServiceUrl(`aivorah-${service}-service`, `${LIVE}/${service}`));

// EXPO_PUBLIC_*_URL points one engine elsewhere (e.g. a locally running service).
export const TEACHING_SERVER_URL = process.env.EXPO_PUBLIC_TEACHING_URL || url('teaching', 3027);
export const CONTENT_SERVER_URL = process.env.EXPO_PUBLIC_CONTENT_URL || url('content', 3026);
export const ENGINES_SERVER_URL = process.env.EXPO_PUBLIC_ENGINES_URL || url('engines', 3028);
