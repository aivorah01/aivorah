// Listen lines in the lesson voice (ElevenLabs audio saved on the server), on web.
import React from 'react';
import { Platform, Text, TouchableOpacity } from 'react-native';
import { render, screen, userEvent, act, fireEvent } from '@testing-library/react-native';
import { useNarration } from '../useNarration';
import { speakWithBoundary, playNarrationClip, playClip } from '../../utils/audio';
import { lessonSpeech } from '../../services/lessonNarrationApi';
import type { ListenStep } from '../../types';

jest.mock('../../utils/audio', () => ({ ...jest.requireActual('../../utils/audio'), speakWithBoundary: jest.fn(), playNarrationClip: jest.fn(), playClip: jest.fn(() => true) }));
jest.mock('../../services/lessonNarrationApi', () => ({ lessonSpeech: jest.fn() }));
const speak = speakWithBoundary as jest.Mock;
const playLine = playNarrationClip as jest.Mock;
const fetchLine = lessonSpeech as jest.Mock;

const timings = [
  { word: 'First', startTime: 0, endTime: 0.3 },
  { word: 'sentence', startTime: 0.3, endTime: 0.8 },
  { word: 'here.', startTime: 0.8, endTime: 1.2 },
];
let clip: { currentTime: number };

function Harness({ steps, lang }: { steps: ListenStep[]; lang?: string }) {
  const h = useNarration(steps, false, lang);
  return (
    <>
      <Text testID="sentenceIdx">{h.sentenceIdx}</Text>
      <Text testID="wordIdx">{h.wordIdx}</Text>
      <TouchableOpacity testID="play" onPress={() => h.playListenStep(0)}><Text>x</Text></TouchableOpacity>
      <TouchableOpacity testID="toggle" onPress={() => h.toggleListenPlay()}><Text>x</Text></TouchableOpacity>
    </>
  );
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const lastPlay = () => playLine.mock.calls[playLine.mock.calls.length - 1];
const prose: ListenStep[] = [{ text: 'First sentence here. Second one.' } as any];

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'web');
  (global as any).Audio = function Audio() {};
  speak.mockReset();
  fetchLine.mockReset();
  (playClip as jest.Mock).mockClear();
  clip = { currentTime: 0 };
  playLine.mockReset().mockImplementation(() => clip);
  fetchLine.mockImplementation(async (text: string) => ({ audioUrl: `https://cdn/${text}.mp3`, wordTimings: text.startsWith('First') ? timings : null }));
});
afterEach(() => { delete (global as any).Audio; });

test('reads each line in the lesson voice, gets the next line ready, and moves on when it ends', async () => {
  const user = userEvent.setup();
  await render(<Harness steps={prose} />);
  await user.press(screen.getByTestId('play'));
  await flush();

  expect(fetchLine).toHaveBeenCalledWith('First sentence here.');
  expect(fetchLine).toHaveBeenCalledWith('Second one.'); // ready before line 1 ends
  expect(speak).not.toHaveBeenCalled();
  expect(lastPlay()[0]).toBe('https://cdn/First sentence here..mp3');
  expect(lastPlay()[2]).toBe(0);

  await act(async () => { lastPlay()[3].onEnd(); });
  await flush();
  expect(screen.getByTestId('sentenceIdx').props.children).toBe(1);
  expect(lastPlay()[0]).toBe('https://cdn/Second one..mp3');
});

test('the highlight follows the clip’s word timings', async () => {
  jest.useFakeTimers();
  try {
    await render(<Harness steps={prose} />);
    await act(async () => { fireEvent.press(screen.getByTestId('play')); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    await act(async () => { lastPlay()[3].onStart(); });
    clip.currentTime = 0.5;
    await act(async () => { jest.advanceTimersByTime(100); });
    expect(screen.getByTestId('wordIdx').props.children).toBe(1);
    clip.currentTime = 0.9;
    await act(async () => { jest.advanceTimersByTime(100); });
    expect(screen.getByTestId('wordIdx').props.children).toBe(2);
  } finally {
    jest.useRealTimers();
  }
});

test('after a pause the saved line plays again from the paused word, without making new audio', async () => {
  const user = userEvent.setup();
  await render(<Harness steps={prose} />);
  await user.press(screen.getByTestId('play'));
  await flush();
  await act(async () => { lastPlay()[3].onStart(); });
  clip.currentTime = 0.5;
  await act(async () => { await new Promise((r) => setTimeout(r, 120)); });
  await user.press(screen.getByTestId('toggle')); // pause on "sentence"
  await user.press(screen.getByTestId('toggle')); // play
  await flush();

  expect(fetchLine.mock.calls.filter(([t]) => t === 'First sentence here.')).toHaveLength(2); // same saved line
  expect(lastPlay()[2]).toBeCloseTo(0.25);
});

test('falls back to the browser voice when the lesson voice is unavailable or the clip fails', async () => {
  fetchLine.mockResolvedValueOnce(null);
  const user = userEvent.setup();
  await render(<Harness steps={prose} />);
  await user.press(screen.getByTestId('play'));
  await flush();
  expect(speak).toHaveBeenCalledTimes(1);
  expect(speak.mock.calls[0][0]).toBe('First sentence here.');

  await act(async () => { speak.mock.calls[0][2](); }); // line 1 ends
  await flush();
  await act(async () => { lastPlay()[3].onFail(); });
  expect(speak).toHaveBeenCalledTimes(2);
  expect(speak.mock.calls[1][0]).toBe('Second one.');
});

test('a play’s narrator and characters speak in the lesson voice', async () => {
  const user = userEvent.setup();
  await render(<Harness steps={[{ text: '', lines: [{ speaker: 'Narrator', text: 'One morning.' }, { speaker: 'Fox', text: 'Hello crow.' }] } as any]} />);
  await user.press(screen.getByTestId('play'));
  await flush();
  expect(fetchLine).toHaveBeenCalledWith('One morning.');
  expect(fetchLine).toHaveBeenCalledWith('Hello crow.');
  expect(speak).not.toHaveBeenCalled();
});

test('an Urdu lesson speaks in the lesson voice too', async () => {
  const user = userEvent.setup();
  await render(<Harness steps={[{ text: 'یہ ایک کتاب ہے۔' } as any]} lang="ur" />);
  await user.press(screen.getByTestId('play'));
  await flush();
  expect(fetchLine).toHaveBeenCalledWith('یہ ایک کتاب ہے۔');
  expect(speak).not.toHaveBeenCalled();
});

test('a recorded line is read in the lesson voice; the recording plays only when that is unavailable', async () => {
  const user = userEvent.setup();
  const steps = [{ text: '', lines: [{ speaker: 'Fox', text: 'Hello crow.', audio: 'https://cdn/fox.mp3' }] } as any];
  await render(<Harness steps={steps} />);
  await user.press(screen.getByTestId('play'));
  await flush();
  expect(fetchLine).toHaveBeenCalledWith('Hello crow.');
  expect(playClip).not.toHaveBeenCalled();
});

test('when the lesson voice is unavailable a recorded line plays its recording', async () => {
  fetchLine.mockResolvedValue(null);
  const user = userEvent.setup();
  await render(<Harness steps={[{ text: '', lines: [{ speaker: 'Fox', text: 'Hello crow.', audio: 'https://cdn/fox.mp3' }] } as any]} />);
  await user.press(screen.getByTestId('play'));
  await flush();
  expect(playClip).toHaveBeenCalledWith('https://cdn/fox.mp3', 1, expect.any(Function), expect.any(Function));
  expect(speak).not.toHaveBeenCalled();
});

test('the maths tutor speaks in the lesson voice', async () => {
  const user = userEvent.setup();
  await render(<Harness steps={[{ text: '', lines: [{ speaker: 'Tutor', text: 'Add the ones first.' }] } as any]} />);
  await user.press(screen.getByTestId('play'));
  await flush();
  expect(fetchLine).toHaveBeenCalledWith('Add the ones first.');
  expect(speak).not.toHaveBeenCalled();
});
