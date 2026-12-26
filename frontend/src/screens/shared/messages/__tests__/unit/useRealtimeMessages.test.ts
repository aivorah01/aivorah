import { renderHook, act } from '@testing-library/react-native';
import { authHeader } from '../../../../../services/authHeader';
import { useRealtimeMessages } from '../../hooks/useRealtimeMessages';

jest.mock('../../../../../services/authHeader', () => ({ authHeader: jest.fn() }));

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  onopen: (() => void | Promise<void>) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e?: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: string[] = [];
  closed = false;
  url: string;

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }
  send(data: string) { this.sent.push(data); }
  close() { this.closed = true; this.onclose?.(); }
}

beforeEach(() => {
  MockWebSocket.instances = [];
  (global as any).WebSocket = MockWebSocket;
  (authHeader as jest.Mock).mockResolvedValue({ Authorization: 'Bearer tok-1' });
});

test('connects to the realtime endpoint and proves who the user is with their sign-in token', async () => {
  await renderHook(() => useRealtimeMessages('user@x.com', jest.fn()));

  const ws = MockWebSocket.instances[0];
  expect(ws.url).toMatch(/\/messages\/realtime$/);
  expect(ws.url.startsWith('ws')).toBe(true);

  await ws.onopen?.();
  expect(ws.sent).toEqual([JSON.stringify({ type: 'auth', token: 'tok-1', email: 'user@x.com' })]);
});

test('sends nothing when there is no sign-in', async () => {
  (authHeader as jest.Mock).mockRejectedValue(new Error('not signed in'));
  await renderHook(() => useRealtimeMessages('user@x.com', jest.fn()));
  const ws = MockWebSocket.instances[0];
  await ws.onopen?.();
  expect(ws.sent).toEqual([]);
});

test.each([[1006, 2], [4401, 1]])('after close code %i there are %i connections in total', async (code, total) => {
  jest.useFakeTimers();
  try {
    await renderHook(() => useRealtimeMessages('user@x.com', jest.fn()));
    MockWebSocket.instances[0].onclose?.({ code });
    jest.advanceTimersByTime(60000);
    expect(MockWebSocket.instances).toHaveLength(total);
  } finally {
    jest.useRealTimers();
  }
});

test('calls onMessage when a message-type payload arrives', async () => {
  const onMessage = jest.fn();
  await renderHook(() => useRealtimeMessages('user@x.com', onMessage));

  const ws = MockWebSocket.instances[0];
  ws.onmessage?.({ data: JSON.stringify({ type: 'message', message: { id: 1 } }) });

  expect(onMessage).toHaveBeenCalledTimes(1);
});

test('ignores non-message payloads', async () => {
  const onMessage = jest.fn();
  await renderHook(() => useRealtimeMessages('user@x.com', onMessage));

  const ws = MockWebSocket.instances[0];
  ws.onmessage?.({ data: JSON.stringify({ type: 'ping' }) });

  expect(onMessage).not.toHaveBeenCalled();
});

test('does not connect when userEmail is empty', async () => {
  await renderHook(() => useRealtimeMessages('', jest.fn()));
  expect(MockWebSocket.instances).toHaveLength(0);
});

test('closes the socket on unmount', async () => {
  const { unmount } = await renderHook(() => useRealtimeMessages('user@x.com', jest.fn()));
  const ws = MockWebSocket.instances[0];
  await act(async () => { unmount(); });
  expect(ws.closed).toBe(true);
});
