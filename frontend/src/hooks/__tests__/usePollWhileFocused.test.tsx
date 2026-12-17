import React from 'react';
import { render, act } from '@testing-library/react-native';
import { usePollWhileFocused } from '../usePollWhileFocused';

// A screen that can be left and returned to while staying mounted.
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual('react');
    const focused = mockFocused;
    useEffect(() => (focused ? cb() : undefined), [cb, focused]);
  },
}));

function Screen({ refresh }: { refresh: () => void }) {
  usePollWhileFocused(refresh, 1000);
  return null;
}
const tick = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });

beforeEach(() => { mockFocused = true; jest.useFakeTimers(); });
afterEach(() => jest.useRealTimers());

test('polls on view, stops when left although still mounted, resumes on return', async () => {
  const refresh = jest.fn();
  const view = await render(<Screen refresh={refresh} />);
  expect(refresh).not.toHaveBeenCalled(); // the first load belongs to the caller
  await tick(3000);
  expect(refresh).toHaveBeenCalledTimes(3);

  mockFocused = false;
  await view.rerender(<Screen refresh={refresh} />);
  await tick(10000);
  expect(refresh).toHaveBeenCalledTimes(3);

  mockFocused = true;
  await view.rerender(<Screen refresh={refresh} />);
  await tick(1000);
  expect(refresh).toHaveBeenCalledTimes(4);
});

test('always runs the newest callback, without restarting the clock', async () => {
  const first = jest.fn(); const second = jest.fn();
  const view = await render(<Screen refresh={first} />);
  await tick(600);
  await view.rerender(<Screen refresh={second} />);
  await tick(400);
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledTimes(1);
});

test('stops after unmount', async () => {
  const refresh = jest.fn();
  const view = await render(<Screen refresh={refresh} />);
  await view.unmount();
  await tick(5000);
  expect(refresh).not.toHaveBeenCalled();
});
