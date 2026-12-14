// AI Teacher in a topic's Ask Aivorah tab: on entry (avatar, India-time topic
// greeting, a question box, one Start button), typed questions sent with the
// page's subject/chapter/topic and answered aloud on the board, a typed answer
// to a practice question, voice (Start → listen → Stop), and leaving the page
// or tab turning the microphone off. Also: the old /AITeacher link redirects.
import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import AITeacherPanel from '../components/AITeacherPanel';
import AITeacherRedirect from '../AITeacherRedirect';
import TeachingBoard from '../components/TeachingBoard';
import type { VoiceDrivers, Recognizer } from '../voice/VoiceSession';
import type { TurnResponse } from '../services/aiTeacherApi';

const mockTurn = jest.fn();
jest.mock('../services/aiTeacherApi', () => ({
  aiTeacherApi: {
    me: jest.fn(async () => ({ firstName: 'Asha', grade: 'Grade 6', curriculum: 'CBSE' })),
    turn: (...args: any[]) => mockTurn(...args),
  },
}));
let mockUser: any = { name: 'Asha Rao', role: 'student', learningBuddy: { buddyId: 'meera', customName: null, costumeId: 'school', emotion: 'happy' } };
jest.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../../../../context/ThemeContext', () => ({
  useTheme: () => ({ colors: require('../../../../theme').darkColors, isDark: true }),
}));
const mockFocusCleanups: (() => void)[] = [];
let mockFocused = true;
jest.mock('@react-navigation/native', () => {
  const R = require('react');
  return {
    useFocusEffect: (fn: () => (() => void) | void) => {
      R.useEffect(() => { const c = fn(); if (c) mockFocusCleanups.push(c); return c || undefined; }, [fn]);
    },
    useIsFocused: () => mockFocused,
  };
});

type FakeRec = Recognizer & { start: jest.Mock; abort: jest.Mock };
let recs: FakeRec[];
let spoken: { text: string; h: { onStart(): void; onBoundary(charIndex: number): void; onEnd(): void } }[];
let timers: Map<number, () => void>;
let drivers: VoiceDrivers & { cancelSpeech: jest.Mock };

beforeEach(() => {
  jest.clearAllMocks();
  mockFocusCleanups.length = 0;
  mockFocused = true;
  recs = []; spoken = []; timers = new Map();
  let id = 0;
  drivers = {
    supported: () => true,
    requestMic: jest.fn(async () => ({ granted: true })),
    createRecognizer: () => { const r = { onresult: null, onend: null, onerror: null, start: jest.fn(), abort: jest.fn() } as unknown as FakeRec; recs.push(r); return r; },
    speak: (text, _lang, h) => { spoken.push({ text, h }); },
    cancelSpeech: jest.fn(),
    setTimer: (fn) => { id += 1; timers.set(id, fn); return id; },
    clearTimer: (t) => { timers.delete(t); },
  };
});

const tick = async () => { await act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); }); };
const play = async (i: number) => { await act(async () => { spoken[i].h.onStart(); spoken[i].h.onEnd(); }); await tick(); };
async function sayAloud(text: string) {
  await act(async () => { recs.at(-1)!.onresult!(text, true); });
  await act(async () => { const fns = [...timers.values()]; timers.clear(); fns.forEach((f) => f()); });
  await tick();
}

const LCM_LESSON: TurnResponse = {
  kind: 'lesson', language: 'en', board: 'replace', practice: null, feedback: null, state: { topicKey: 'k' },
  topic: { key: 'k', title: 'LCM', subject: 'Mathematics', grade: 6, source: 'CBSE Grade 6 Mathematics · Ch 5 Prime Time', grounded: true },
  blocks: [
    { id: 'b1', type: 'text', text: 'The least common multiple is the smallest number both divide into.' },
    { id: 'b2', type: 'equation', lines: ['12 = 2^2 \\times 3', 'LCM = 2^2 \\times 3^2 = 36'], highlightLast: true },
  ],
  segments: [
    { id: 's1', caption: 'LCM is the least common multiple.', speech: 'LCM is the least common multiple.', reveal: ['b1'] },
    { id: 's2', caption: 'So the LCM of 12 and 18 is 36.', speech: 'So the LCM of 12 and 18 is 36.', reveal: ['b2'] },
  ],
};

const PRACTICE: TurnResponse = {
  kind: 'practice', language: 'en', board: 'keep', topic: LCM_LESSON.topic, feedback: null, state: { topicKey: 'k', questionId: 'q1' }, blocks: [],
  practice: { id: 'q1', prompt: 'Find the LCM of 8 and 12.', answerFormat: 'number', durationSeconds: 60 },
  segments: [{ id: 'p1', caption: 'Find the LCM of 8 and 12. You have 1 minute.', speech: 'Find the LCM of 8 and 12.', reveal: [] }],
};

const FEEDBACK: TurnResponse = {
  kind: 'feedback', language: 'en', board: 'keep', topic: LCM_LESSON.topic, practice: null, state: { topicKey: 'k' },
  feedback: { correct: true, expected: '24', given: '24', message: 'Correct! The LCM of 8 and 12 is 24.' },
  blocks: [{ id: 'f1', type: 'equation', lines: ['8 = 2^3', 'LCM = 2^3 \\times 3 = 24'], highlightLast: true }],
  segments: [{ id: 'fs', caption: 'Correct! The LCM of 8 and 12 is 24.', speech: 'Correct!', reveal: ['f1'] }],
};

const colors = require('../../../../theme').darkColors;
const CONTEXT = { subject: 'Mathematics', chapter: 'Prime Time', topic: 'Common Multiples and Common Factors' };
const renderPanel = () => render(<AITeacherPanel context={CONTEXT} colors={colors} drivers={drivers} />);
async function typeQuestion(text: string) {
  await fireEvent.changeText(screen.getByTestId('ai-teacher-input'), text);
  await fireEvent.press(screen.getByTestId('ai-teacher-ask'));
  await tick();
}

test('on entry: the buddy, a topic greeting, a question box and one Start button; silent, mic off', async () => {
  await renderPanel();
  await tick();
  expect(screen.getByTestId('ai-teacher-buddy').props.accessibilityLabel).toBe('Meera, your AI Teacher');
  expect(screen.getByTestId('ai-teacher-caption')).toHaveTextContent(/^Good (morning|afternoon|evening), Asha! I'm Meera, your AI Teacher\. Ask me anything about “Common Multiples and Common Factors”\.$/);
  expect(screen.getByPlaceholderText('Ask about Common Multiples and Common Factors…')).toBeTruthy();
  expect(screen.getByTestId('ai-teacher-voice')).toHaveTextContent(/Start/);
  expect(screen.getByTestId('ai-teacher-mic-state')).toHaveTextContent('Microphone off');
  expect(screen.getByTestId('ai-teacher-ask').props.accessibilityState).toMatchObject({ disabled: true });
  expect(screen.queryByTestId('ai-teacher-status')).toBeNull();
  expect(drivers.requestMic).not.toHaveBeenCalled();
  expect(spoken).toHaveLength(0);
});

test('a typed question is sent with the topic context, spoken without the microphone, and the board reveals in step', async () => {
  mockTurn.mockResolvedValueOnce(LCM_LESSON);
  await renderPanel();
  await tick();
  await typeQuestion('  what is LCM  ');
  expect(mockTurn).toHaveBeenCalledTimes(1);
  expect(mockTurn.mock.calls[0][0]).toBe('what is LCM');
  expect(mockTurn.mock.calls[0][1]).toEqual({});
  expect(mockTurn.mock.calls[0][3]).toEqual(CONTEXT);
  expect(drivers.requestMic).not.toHaveBeenCalled();
  expect(spoken[0].text).toBe('LCM is the least common multiple.'); // no greeting before a typed question
  expect(screen.getByTestId('ai-teacher-input').props.value).toBe('');
  expect(screen.getByTestId('board-title')).toHaveTextContent('LCM');
  expect(screen.getByText(/From your book: CBSE Grade 6 Mathematics/)).toBeTruthy();
  expect(screen.queryByTestId('board-block-text')).toBeNull(); // not yet said

  await act(async () => { spoken[0].h.onStart(); });
  expect(screen.getByTestId('ai-teacher-status')).toHaveTextContent(/Speaking…/);
  expect(screen.getByTestId('ai-teacher-voice')).toHaveTextContent(/Stop/); // Stop silences a typed answer too
  expect(screen.getByTestId('ai-teacher-mic-state')).toHaveTextContent('Microphone off');
  expect(screen.getByTestId('ai-teacher-caption')).toHaveTextContent('LCM is the least common multiple.');
  expect(screen.getByTestId('board-block-text')).toBeTruthy();
  await act(async () => { spoken[0].h.onEnd(); });
  await tick();
  await play(1);
  const eq = screen.getByTestId('board-equation');
  expect(within(eq).getByText('LCM = 2² × 3² = 36')).toBeTruthy();
  // Done: back to idle, and the microphone was never opened.
  expect(screen.queryByTestId('ai-teacher-status')).toBeNull();
  expect(screen.getByTestId('ai-teacher-voice')).toHaveTextContent(/Start/);
  expect(recs).toHaveLength(0);
});

test('quick asks send their wording; the server state is echoed back on the next question', async () => {
  mockTurn.mockResolvedValueOnce(LCM_LESSON).mockResolvedValueOnce(PRACTICE);
  await renderPanel();
  await tick();
  await fireEvent.press(screen.getAllByTestId('ai-teacher-quick-ask')[0]);
  await tick();
  expect(mockTurn.mock.calls[0][0]).toBe('Explain this topic');
  await fireEvent.press(screen.getAllByTestId('ai-teacher-quick-ask')[2]);
  await tick();
  expect(mockTurn.mock.calls[1][0]).toBe('Give me a question to practise');
  expect(mockTurn.mock.calls[1][1]).toEqual({ topicKey: 'k' });
  expect(mockTurn.mock.calls[1][3]).toEqual(CONTEXT);
});

test('practice: typed answer after the timer starts gets feedback; a new question cancels what was being said', async () => {
  mockTurn.mockResolvedValueOnce(PRACTICE).mockResolvedValueOnce(FEEDBACK);
  await renderPanel();
  await tick();
  await typeQuestion('give me a question');
  const card = screen.getByTestId('practice-card');
  expect(within(card).getByTestId('practice-prompt')).toHaveTextContent('Find the LCM of 8 and 12.');
  expect(within(card).getByText('Type or say your answer.')).toBeTruthy();
  expect(screen.queryByTestId('practice-timer')).toBeNull(); // not while the question is being read
  await play(0);
  expect(screen.getByTestId('practice-timer')).toHaveTextContent(/0(1:00|0:5\d)/);
  expect(screen.getByTestId('ai-teacher-caption')).toHaveTextContent('Type or say your answer when you’re ready.');

  await typeQuestion('24');
  expect(mockTurn.mock.calls[1][0]).toBe('24');
  expect(mockTurn.mock.calls[1][1]).toEqual({ topicKey: 'k', questionId: 'q1' });
  expect(screen.getByTestId('practice-feedback')).toHaveTextContent(/Correct! The LCM of 8 and 12 is 24\./);
  expect(screen.queryByTestId('practice-timer')).toBeNull();
  await act(async () => { spoken[1].h.onStart(); });
  expect(within(screen.getByTestId('practice-feedback')).getByText('LCM = 2³ × 3 = 24')).toBeTruthy();

  // Typing again while it is still speaking: speech stops at once and the late end is ignored.
  mockTurn.mockResolvedValueOnce(LCM_LESSON);
  const cancels = drivers.cancelSpeech.mock.calls.length;
  await typeQuestion('explain it again');
  expect(drivers.cancelSpeech.mock.calls.length).toBeGreaterThan(cancels);
  await act(async () => { spoken[1].h.onEnd(); });
  await tick();
  expect(spoken.at(-1)!.text).toBe('LCM is the least common multiple.');
});

test('Start → greeting → ask aloud → spoken lesson, listening again; Stop keeps the board', async () => {
  mockTurn.mockResolvedValueOnce(LCM_LESSON);
  await renderPanel();
  await tick();
  await fireEvent.press(screen.getByTestId('ai-teacher-voice'));
  await tick();
  expect(screen.getByTestId('ai-teacher-voice')).toHaveTextContent(/Stop/);
  expect(screen.getByTestId('ai-teacher-mic-state')).toHaveTextContent('Microphone on');
  expect(spoken[0].text).toMatch(/Asha! I'm Meera, your AI Teacher\. Ask me anything about/);
  await play(0);
  expect(screen.getByTestId('ai-teacher-status')).toHaveTextContent(/Listening…/);

  await sayAloud('explain LCM');
  expect(mockTurn.mock.calls[0][0]).toBe('explain LCM');
  expect(mockTurn.mock.calls[0][3]).toEqual(CONTEXT);
  await play(1); await play(2);
  expect(screen.getByTestId('ai-teacher-status')).toHaveTextContent(/Listening…/);

  await fireEvent.press(screen.getByTestId('ai-teacher-voice'));
  expect(recs.at(-1)!.abort).toHaveBeenCalled();
  expect(screen.getByTestId('ai-teacher-voice')).toHaveTextContent(/Start/);
  expect(screen.getByTestId('ai-teacher-mic-state')).toHaveTextContent('Microphone off');
  expect(screen.getByTestId('board-equation')).toBeTruthy();
});

test('leaving the page turns the microphone off and silences the teacher', async () => {
  await renderPanel();
  await tick();
  await fireEvent.press(screen.getByTestId('ai-teacher-voice'));
  await tick();
  await play(0);
  const rec = recs.at(-1)!;
  await act(async () => { mockFocusCleanups.forEach((c) => c()); });
  expect(rec.abort).toHaveBeenCalled();
  expect(drivers.cancelSpeech).toHaveBeenCalled();
  expect(screen.getByTestId('ai-teacher-voice')).toHaveTextContent(/Start/);
});

test('switching tabs (unmounting the panel) stops the voice too', async () => {
  const view = await renderPanel();
  await tick();
  await fireEvent.press(screen.getByTestId('ai-teacher-voice'));
  await tick();
  await play(0);
  const rec = recs.at(-1)!;
  await act(async () => { view.unmount(); });
  expect(rec.abort).toHaveBeenCalled();
});

test('microphone denied: the message is shown, the button stays on Start, and typing still works', async () => {
  drivers.requestMic = jest.fn(async () => ({ granted: false, reason: 'denied' as const }));
  mockTurn.mockResolvedValueOnce(LCM_LESSON);
  await renderPanel();
  await tick();
  await fireEvent.press(screen.getByTestId('ai-teacher-voice'));
  await tick();
  expect(screen.getByTestId('ai-teacher-error')).toHaveTextContent(/Microphone access is blocked/);
  expect(screen.getByTestId('ai-teacher-voice')).toHaveTextContent(/Start/);
  expect(spoken).toHaveLength(0);
  await typeQuestion('what is LCM');
  expect(screen.queryByTestId('ai-teacher-error')).toBeNull();
  expect(spoken[0].text).toBe('LCM is the least common multiple.');
});

test('a browser without speech recognition: Start explains, typing still answers', async () => {
  drivers.supported = () => false;
  mockTurn.mockResolvedValueOnce(LCM_LESSON);
  await renderPanel();
  await tick();
  await fireEvent.press(screen.getByTestId('ai-teacher-voice'));
  expect(screen.getByTestId('ai-teacher-error')).toHaveTextContent(/You can still type your question/);
  await typeQuestion('what is LCM');
  expect(mockTurn).toHaveBeenCalledTimes(1);
});

test('the old /AITeacher page sends the student to My Learning Paths', async () => {
  const navigate = jest.fn();
  await render(<AITeacherRedirect navigation={{ navigate }} />);
  expect(navigate).toHaveBeenCalledWith('LearningPaths');
});

describe('TeachingBoard', () => {
  const practice = { id: 'q1', prompt: 'Find the LCM of 6 and 9.', answerFormat: 'number' as const, durationSeconds: 30 };

  test("shows Time's up when the countdown has run out", async () => {
    await render(<TeachingBoard topic={null} blocks={[]} revealed={new Set()} colors={colors}
      practice={{ practice, timerEndsAt: Date.now() - 1000, feedback: null, feedbackBlocks: [] }} />);
    expect(screen.getByTestId('practice-timer')).toHaveTextContent(/Time's up/);
    expect(screen.getByTestId('practice-time-up')).toBeTruthy();
  });

  test('labels a general explanation that is not from the textbook', async () => {
    await render(<TeachingBoard colors={colors} blocks={[{ id: 'n', type: 'note', text: 'This example was made up by AI Teacher.' }]} revealed={new Set(['n'])} practice={null}
      topic={{ key: null, title: 'Photosynthesis', subject: 'Science', grade: null, source: null, grounded: false }} />);
    expect(screen.getByText('General explanation (not from your textbook)')).toBeTruthy();
    expect(screen.getByText('This example was made up by AI Teacher.')).toBeTruthy();
  });

  test('a wrong answer shows the message and the worked solution once revealed', async () => {
    await render(<TeachingBoard topic={null} blocks={[]} colors={colors} revealed={new Set(['w'])}
      practice={{ practice, timerEndsAt: null, feedback: { correct: false, message: 'Not quite. 54 is a common multiple, but not the least.' },
        feedbackBlocks: [{ id: 'w', type: 'equation', lines: ['6 = 2 \\times 3', '9 = 3^2', 'LCM = 2 \\times 3^2 = 18'], highlightLast: true }] }} />);
    expect(screen.getByTestId('practice-feedback')).toHaveTextContent(/Not quite\. 54 is a common multiple/);
    expect(screen.getByText('LCM = 2 × 3² = 18')).toBeTruthy();
    expect(screen.queryByText('Type or say your answer.')).toBeNull();
  });
});
