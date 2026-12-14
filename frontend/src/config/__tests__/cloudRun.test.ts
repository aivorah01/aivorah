// The one-setting switch from Render to Google Cloud Run (see ../cloudRun.ts).
const ENV_KEYS = ['EXPO_PUBLIC_GCP_PROJECT_NUMBER', 'EXPO_PUBLIC_GCP_REGION'] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

function load<T>(path: string, env: Partial<Record<(typeof ENV_KEYS)[number], string>>): T {
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, env);
  let mod: T | undefined;
  jest.isolateModules(() => { mod = require(path); });
  return mod as T;
}

type CloudRun = typeof import('../cloudRun');

test('without a project number every service keeps its Render address', () => {
  const { USE_CLOUD_RUN, liveServiceUrl, isOwnCloudRunUrl } = load<CloudRun>('../cloudRun', {});
  expect(USE_CLOUD_RUN).toBe(false);
  expect(liveServiceUrl('aivorah-auth-service', 'https://aivorah-auth-service-1.onrender.com'))
    .toBe('https://aivorah-auth-service-1.onrender.com');
  expect(isOwnCloudRunUrl('https://aivorah-auth-service-123.asia-south1.run.app/user/sync')).toBe(false);
});

test('with a project number services move to their Cloud Run address (Mumbai by default)', () => {
  const { liveServiceUrl } = load<CloudRun>('../cloudRun', { EXPO_PUBLIC_GCP_PROJECT_NUMBER: '123456789012' });
  expect(liveServiceUrl('aivorah-auth-service', 'https://aivorah-auth-service-1.onrender.com'))
    .toBe('https://aivorah-auth-service-123456789012.asia-south1.run.app');
});

test('the region can be changed', () => {
  const { liveServiceUrl } = load<CloudRun>('../cloudRun', {
    EXPO_PUBLIC_GCP_PROJECT_NUMBER: '42', EXPO_PUBLIC_GCP_REGION: 'us-central1',
  });
  expect(liveServiceUrl('aivorah-profile-service', 'x')).toBe('https://aivorah-profile-service-42.us-central1.run.app');
});

test('a malformed project number is ignored rather than producing broken addresses', () => {
  const { USE_CLOUD_RUN } = load<CloudRun>('../cloudRun', { EXPO_PUBLIC_GCP_PROJECT_NUMBER: 'my-project' });
  expect(USE_CLOUD_RUN).toBe(false);
});

test('only our own project\'s services count as ours', () => {
  const { isOwnCloudRunUrl } = load<CloudRun>('../cloudRun', { EXPO_PUBLIC_GCP_PROJECT_NUMBER: '42' });
  expect(isOwnCloudRunUrl('https://aivorah-auth-service-42.asia-south1.run.app/user/sync')).toBe(true);
  expect(isOwnCloudRunUrl('https://aivorah-auth-service-42.asia-south1.run.app')).toBe(true);
  expect(isOwnCloudRunUrl('https://aivorah-auth-service-99.asia-south1.run.app/user/sync')).toBe(false);
  expect(isOwnCloudRunUrl('https://aivorah-auth-service-42.us-central1.run.app/x')).toBe(false);
  expect(isOwnCloudRunUrl('https://aivorah-auth-service-42.asia-south1.run.app.evil.com/x')).toBe(false);
  expect(isOwnCloudRunUrl('https://evil.com/?u=https://aivorah-auth-service-42.asia-south1.run.app')).toBe(false);
});

test('every service config and the sign-in token follow the switch', () => {
  load<CloudRun>('../cloudRun', { EXPO_PUBLIC_GCP_PROJECT_NUMBER: '42' });
  let roles: typeof import('../roleServices') | undefined;
  let authFetch: typeof import('../../services/authFetch') | undefined;
  jest.isolateModules(() => {
    roles = require('../roleServices');
    authFetch = require('../../services/authFetch');
  });
  const all = [...roles!.STUDENT_SERVICES, ...roles!.PARENT_SERVICES, ...roles!.TEACHER_SERVICES,
    ...roles!.SCHOOL_ADMIN_SERVICES, ...roles!.PLATFORM_ADMIN_SERVICES];
  expect(all.length).toBeGreaterThan(10);
  for (const url of all) {
    expect(url).toMatch(/^https:\/\/aivorah-[a-z-]+-service-42\.asia-south1\.run\.app$/);
    expect(authFetch!.isOwnServiceUrl(`${url}/health`)).toBe(true);
  }
});
