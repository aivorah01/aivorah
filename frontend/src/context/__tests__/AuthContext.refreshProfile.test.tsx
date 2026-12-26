// Learning Paths and Challenges refresh the profile on focus, with refreshProfile as a dependency.
// That must be one request, not an endless loop.
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { AuthProvider, useAuth, User } from '../AuthContext';

jest.mock('react-native/Libraries/Utilities/Platform', () => ({
  __esModule: true,
  default: { OS: 'web', select: (obj: any) => obj.web ?? obj.default },
  OS: 'web',
  select: (obj: any) => obj.web ?? obj.default,
}));

const mockStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
  setItem: jest.fn(async (k: string, v: string) => { mockStore[k] = v; }),
  removeItem: jest.fn(async (k: string) => { delete mockStore[k]; }),
}));

jest.mock('firebase/app', () => ({ initializeApp: jest.fn(), deleteApp: jest.fn() }));
let mockAuthCallback: ((u: any) => Promise<void>) | null = null;
jest.mock('firebase/auth', () => ({
  onAuthStateChanged: jest.fn((_a: any, cb: any) => { mockAuthCallback = cb; return jest.fn(); }),
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  signOut: jest.fn().mockResolvedValue(undefined),
  updateProfile: jest.fn(),
  GoogleAuthProvider: jest.fn().mockImplementation(() => ({})),
  signInWithPopup: jest.fn(),
}));
jest.mock('../../config/firebase', () => ({ auth: {} }));
jest.mock('../ThemeContext', () => ({ useTheme: () => ({ setThemeMode: jest.fn() }) }));
jest.mock('../../utils/curriculumPrefetch', () => ({ prefetchStudentDashboard: jest.fn() }));

let syncBody: any;
let prefsBody: any;

let userObjects: Set<unknown>;
function Screen({ start }: { start: User }) {
  const { user, login, refreshProfile } = useAuth();
  React.useEffect(() => { userObjects.add(user); });
  React.useEffect(() => { if (user) refreshProfile().catch(() => {}); }, [refreshProfile, !!user]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Text testID="u">{user ? `${user.name}|${user.grade ?? '-'}` : 'none'}</Text>
      <TouchableOpacity testID="login" onPress={() => login(start)}><Text>login</Text></TouchableOpacity>
      <TouchableOpacity testID="twice" onPress={() => { refreshProfile(); refreshProfile(); }}><Text>twice</Text></TouchableOpacity>
    </>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  Object.keys(mockStore).forEach(k => delete mockStore[k]);
  mockAuthCallback = null;
  (global as any).window = { location: { hostname: 'aivorah-frontend.vercel.app', search: '', origin: 'https://aivorah-frontend.vercel.app' } };
  syncBody = { id: 'u1', name: 'Asha', role: 'student', onboardingComplete: true };
  prefsBody = { accountStatus: 'active' };
  (global.fetch as jest.Mock) = jest.fn((url: string) => {
    if (url.includes('/user/sync')) return Promise.resolve({ ok: true, json: async () => syncBody });
    if (url.includes('/user/preferences')) return Promise.resolve({ ok: true, json: async () => prefsBody });
    return Promise.resolve({ ok: true, json: async () => ({}) });
  });
});

const STUDENT: User = { name: 'Asha', email: 'asha@x.test', role: 'student', activeRole: 'student', roles: ['student'], school: 'TSRA', emailVerified: true, onboardingComplete: true };

const syncs = () => (global.fetch as jest.Mock).mock.calls.filter(([url]) => String(url).includes('/user/sync')).length;
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 300)); });

async function setup(start: User) {
  userObjects = new Set();
  const u = userEvent.setup();
  await render(<AuthProvider><Screen start={start} /></AuthProvider>);
  await u.press(screen.getByTestId('login'));
  return u;
}

test('a screen that refreshes on focus asks the server once', async () => {
  await setup(STUDENT);
  await settle();
  expect(syncs()).toBe(1);
});

test('news from the server is shown, still with one request', async () => {
  syncBody = { ...syncBody, name: 'Asha Rao', grade: 'Grade 9' };
  await setup(STUDENT);
  await waitFor(() => expect(screen.getByTestId('u')).toHaveTextContent('Asha Rao|Grade 9'));
  await settle();
  expect(syncs()).toBe(1);
});

test('nothing new keeps the same user, and two refreshes at once share one request', async () => {
  const u = await setup({ ...STUDENT, grade: 'Grade 8' });
  await settle();
  const before = userObjects.size;
  await u.press(screen.getByTestId('twice'));
  await settle();
  expect(syncs()).toBe(2);
  expect(userObjects.size).toBe(before);
});

test('opening a page: sign-in and the screen share one request, with no second look 4 seconds later', async () => {
  // Answers take a moment, as on a real connection, so the two asks overlap.
  const answer = global.fetch as jest.Mock;
  (global.fetch as jest.Mock) = jest.fn(async (url: string) => { await new Promise(r => setTimeout(r, 300)); return answer(url); });
  await setup(STUDENT);
  await act(async () => { await mockAuthCallback?.({ email: STUDENT.email, emailVerified: true, displayName: 'Asha', providerData: [{ providerId: 'password' }] }); });
  await act(async () => { await new Promise(r => setTimeout(r, 4300)); });
  expect(syncs()).toBe(1);
}, 15000);
