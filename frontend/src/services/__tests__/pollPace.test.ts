import { pollDue, serverInTrouble, setServerPace } from '../pollPace';

const NOW = 1_000_000;
let hidden: jest.SpyInstance | undefined;
beforeEach(() => { jest.spyOn(Date, 'now').mockReturnValue(NOW); setServerPace(8000); });
afterEach(() => { hidden = undefined; jest.restoreAllMocks(); });
const after = (ms: number, every?: number) => pollDue(NOW - ms, every);

test('8 seconds normally', () => {
  expect(after(8000)).toBe(true);
  expect(after(4000)).toBe(false);
});

test('the pace from the server slows every timer by the same share', () => {
  setServerPace(32000);
  expect(after(24000)).toBe(false);
  expect(after(32000)).toBe(true);
  expect(after(45000, 15000)).toBe(false);
  expect(after(60000, 15000)).toBe(true);
});

test('an older server without a pace, or a strange one, means 8 seconds; never above a minute', () => {
  for (const odd of [undefined, null, 'x', NaN, 1]) { setServerPace(odd); expect(after(8000)).toBe(true); }
  setServerPace(9_999_999);
  expect(after(60000)).toBe(true);
});

test('a server in trouble is asked half as often each time, and normally again once it answers', () => {
  serverInTrouble();
  expect(after(8000)).toBe(false);
  expect(after(16000)).toBe(true);
  serverInTrouble(); serverInTrouble(); serverInTrouble();
  expect(after(59000)).toBe(false);
  expect(after(60000)).toBe(true);
  setServerPace(8000);
  expect(after(8000)).toBe(true);
});

test('a hidden tab waits 30 seconds', () => {
  if (typeof document === 'undefined') (global as any).document = { visibilityState: 'hidden' };
  else hidden = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  expect(after(16000)).toBe(false);
  expect(after(30000)).toBe(true);
  if (!hidden) delete (global as any).document;
});
