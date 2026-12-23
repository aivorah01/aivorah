// Linking an existing student: the student is emailed a code and the parent enters it.
import { act, renderHook } from '@testing-library/react-native';
import { useMyKids } from '../hooks/useMyKids';

const mockLink = jest.fn();
jest.mock('../services/parentMyKidsService', () => ({
  fetchChildren: jest.fn().mockResolvedValue({ ok: true, json: async () => [] }),
  linkExistingChild: (...a: unknown[]) => mockLink(...a),
}));
const mockUser = { email: 'p@x.com' };
jest.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));

jest.mock('firebase/app', () => ({ initializeApp: jest.fn(), deleteApp: jest.fn() }));
jest.mock('firebase/auth', () => ({ getAuth: jest.fn() }));
jest.mock('../../../../config/firebase', () => ({ __esModule: true, default: {} }));
jest.mock('../../../onboarding/OnboardingScreen', () => ({ CURRICULA: [], getGradesForCurriculum: () => [] }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: jest.fn() }));
jest.mock('../../../../hooks/usePollWhileFocused', () => ({ usePollWhileFocused: jest.fn() }));

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

test('sends a code first, then links with it; a new email needs a new code', async () => {
  const { result } = await renderHook(() => useMyKids());
  await act(async () => { result.current.openModal('link'); });
  await act(async () => { result.current.changeChildEmail('kid@x.com'); });

  mockLink.mockResolvedValueOnce(reply(202, { codeRequired: true }));
  await act(async () => { await result.current.addChild(); });
  expect(mockLink).toHaveBeenLastCalledWith('p@x.com', 'kid@x.com', undefined);
  expect(result.current.linkCodeSent).toBe(true);
  expect(result.current.showModal).toBe(true);

  await act(async () => { result.current.setLinkCode('123'); });
  await act(async () => { await result.current.addChild(); });
  expect(mockLink).toHaveBeenCalledTimes(1); // a short code is not sent

  await act(async () => { result.current.setLinkCode('111111'); });
  mockLink.mockResolvedValueOnce(reply(400, { error: 'This code is not correct. Please try again.' }));
  await act(async () => { await result.current.addChild(); });
  expect(result.current.linkError).toMatch(/not correct/);

  await act(async () => { result.current.setLinkCode('123456'); });
  mockLink.mockResolvedValueOnce(reply(200, { success: true }));
  await act(async () => { await result.current.addChild(); });
  expect(mockLink).toHaveBeenLastCalledWith('p@x.com', 'kid@x.com', '123456');
  expect(result.current.showModal).toBe(false);
  expect(result.current.linkCodeSent).toBe(false);
});
