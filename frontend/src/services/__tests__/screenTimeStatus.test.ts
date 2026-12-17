import { subscribeScreenTimeStatus, SCREEN_TIME_POLL_MS } from '../screenTimeStatus';

const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const listener = () => ({ onStatus: jest.fn(), onSettled: jest.fn() });
const stops: (() => void)[] = [];
const join = (email: string, l: ReturnType<typeof listener>) => {
  const stop = subscribeScreenTimeStatus(email, l);
  stops.push(stop);
  return stop;
};

beforeEach(() => {
  jest.useFakeTimers();
  global.fetch = jest.fn(async () => ({ json: async () => ({ isLocked: false }) })) as any;
});
afterEach(() => { stops.splice(0).forEach((s) => s()); jest.useRealTimers(); });

test('many mounted screens make one request per interval, and all get the answer', async () => {
  const screens = [listener(), listener(), listener()];
  screens.forEach((l) => join('s@x.y', l));
  await flush();
  expect(fetch).toHaveBeenCalledTimes(1);

  (fetch as jest.Mock).mockResolvedValue({ json: async () => ({ isLocked: true }) });
  jest.advanceTimersByTime(SCREEN_TIME_POLL_MS);
  await flush();
  expect(fetch).toHaveBeenCalledTimes(2);
  screens.forEach((l) => expect(l.onStatus).toHaveBeenLastCalledWith({ isLocked: true }));
});

test('a screen opened later gets the latest answer at once, without a request', async () => {
  join('s@x.y', listener());
  await flush();
  const later = listener();
  join('s@x.y', later);
  expect(later.onStatus).toHaveBeenCalledWith({ isLocked: false });
  expect(later.onSettled).toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('polling stops when the last screen closes, and the next login starts fresh', async () => {
  const stop = join('s@x.y', listener());
  await flush();
  stop();
  jest.advanceTimersByTime(SCREEN_TIME_POLL_MS * 3);
  expect(fetch).toHaveBeenCalledTimes(1);
  const next = listener();
  join('s@x.y', next);
  expect(next.onStatus).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('another student never receives this student\'s status', async () => {
  const a = listener(); const b = listener();
  join('a@x.y', a);
  await flush();
  (fetch as jest.Mock).mockResolvedValue({ json: async () => ({ isLocked: true }) });
  join('b@x.y', b);
  await flush();
  expect(a.onStatus).toHaveBeenCalledTimes(1);
  expect(b.onStatus).toHaveBeenCalledWith({ isLocked: true });
});

test('a failed check still settles and the next interval retries', async () => {
  (fetch as jest.Mock).mockRejectedValueOnce(new Error('down'));
  const l = listener();
  join('s@x.y', l);
  await flush();
  expect(l.onStatus).not.toHaveBeenCalled();
  expect(l.onSettled).toHaveBeenCalled();
  jest.advanceTimersByTime(SCREEN_TIME_POLL_MS);
  await flush();
  expect(l.onStatus).toHaveBeenCalledWith({ isLocked: false });
});
