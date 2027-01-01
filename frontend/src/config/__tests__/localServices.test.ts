// Local mode points every service at its path on the one local backend (backend/server.js).
import { localServiceUrl } from '../localServices';

test('each service maps to its path on the local backend, like on Cloud Run', () => {
  expect(localServiceUrl('aivorah-auth-service')).toBe('http://localhost:4000/auth');
  expect(localServiceUrl('aivorah-world-and-you-service')).toBe('http://localhost:4000/world-and-you');
  expect(localServiceUrl('aivorah-learning-paths-service')).toBe('http://localhost:4000/learning-paths');
});

test('two services never share a local address (the old per-service ports clashed)', () => {
  const services = ['ai-coach', 'assignments', 'attendance', 'auth', 'bedtime-stories', 'challenges',
    'daily-habits', 'help-center', 'leaderboard', 'learning-paths', 'messages', 'parental-controls',
    'platform-admin', 'profile', 'schedule', 'school-admin', 'students', 'teacher-dashboard',
    'timetable-resources', 'world-and-you'].map((s) => localServiceUrl(`aivorah-${s}-service`));
  expect(new Set(services).size).toBe(services.length);
});
