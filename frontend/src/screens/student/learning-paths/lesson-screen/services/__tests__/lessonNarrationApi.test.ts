import { Platform } from 'react-native';
import * as audio from '../../utils/audio';
import { lessonSpeech, sayInLessonVoice, __resetLessonSpeech } from '../lessonNarrationApi';

jest.mock('../../../../../../config/firebase', () => ({
  auth: { authStateReady: async () => {}, currentUser: { getIdToken: async () => 'tok' } },
}));
jest.mock('../../../../../../config/learningPathsServerUrl', () => ({ __esModule: true, default: 'https://lp.test' }));

const ok = (body: any) => ({ ok: true, status: 200, json: async () => body });
const realFetch = global.fetch;

beforeEach(() => {
  __resetLessonSpeech();
  global.fetch = jest.fn() as any;
});
afterAll(() => { global.fetch = realFetch; });

test('asks the service once per line, signed in, and reuses the answer', async () => {
  (global.fetch as jest.Mock).mockResolvedValue(ok({ audioUrl: 'https://cdn/a.mp3', wordTimings: [{ word: 'Hi', startTime: 0, endTime: 0.2 }], cached: true }));
  const [a, b] = await Promise.all([lessonSpeech('Hi.'), lessonSpeech('Hi.')]);
  expect(a).toEqual({ audioUrl: 'https://cdn/a.mp3', wordTimings: [{ word: 'Hi', startTime: 0, endTime: 0.2 }] });
  expect(b).toBe(a);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
  expect(url).toBe('https://lp.test/lesson-narration/speech');
  expect(init.headers.Authorization).toBe('Bearer tok');
  expect(JSON.parse(init.body)).toEqual({ text: 'Hi.' });
});

test('when narration is off on the server it stops asking for a while', async () => {
  (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 503, json: async () => ({}) });
  await expect(lessonSpeech('One.')).resolves.toBeNull();
  await expect(lessonSpeech('Two.')).resolves.toBeNull();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('a network error gives null and the line is tried again next time', async () => {
  (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(ok({ audioUrl: 'u', wordTimings: null }));
  await expect(lessonSpeech('Hi.')).resolves.toBeNull();
  await expect(lessonSpeech('Hi.')).resolves.toEqual({ audioUrl: 'u', wordTimings: null });
});

describe('sayInLessonVoice', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
    (global as any).Audio = function Audio() {};
  });
  afterEach(() => { jest.restoreAllMocks(); delete (global as any).Audio; });

  test('plays a tapped word in the lesson voice', async () => {
    const play = jest.spyOn(audio, 'playNarrationClip').mockReturnValue({} as any);
    const speak = jest.spyOn(audio, 'speakWithBoundary').mockImplementation(() => {});
    (global.fetch as jest.Mock).mockResolvedValue(ok({ audioUrl: 'https://cdn/w.mp3', wordTimings: null }));
    sayInLessonVoice('photosynthesis');
    await new Promise((r) => setTimeout(r, 0));
    expect(play).toHaveBeenCalledWith('https://cdn/w.mp3', 1, 0, expect.any(Object));
    expect(speak).not.toHaveBeenCalled();
  });

  test('falls back to the browser voice', async () => {
    const speak = jest.spyOn(audio, 'speakWithBoundary').mockImplementation(() => {});
    (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 503, json: async () => ({}) });
    sayInLessonVoice('leaf');
    await new Promise((r) => setTimeout(r, 0));
    expect(speak.mock.calls[0][0]).toBe('leaf');
  });
});
