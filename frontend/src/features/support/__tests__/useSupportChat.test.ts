import { renderHook, act } from '@testing-library/react-native';
import { useSupportChat } from '../useSupportChat';
import * as supportApi from '../supportApi';

jest.mock('../supportApi');

describe('useSupportChat', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('seeds the conversation with the given greeting', async () => {
    const { result } = await renderHook(() => useSupportChat({ firstName: 'Priya', greeting: 'Hi there!', role: 'teacher', facts: [{ q: 'Q', a: 'A' }] }));
    expect(result.current.chatMsgs).toHaveLength(1);
    expect(result.current.chatMsgs[0]).toMatchObject({ role: 'ai', text: 'Hi there!' });
  });

  it('sendSupportMessage appends the user message and the AI reply', async () => {
    (supportApi.sendChatMessage as jest.Mock).mockResolvedValueOnce('Sure, here is how.');
    const { result } = await renderHook(() => useSupportChat({ firstName: 'Priya', greeting: 'Hi there!', role: 'teacher', facts: [{ q: 'Q', a: 'A' }] }));
    await act(async () => result.current.sendSupportMessage('How do I add a teacher?'));
    expect(supportApi.sendChatMessage).toHaveBeenCalledWith('How do I add a teacher?', 'Priya', { role: 'teacher', history: [], facts: [{ q: 'Q', a: 'A' }] });
    expect(result.current.chatMsgs).toHaveLength(3);
    expect(result.current.chatMsgs[1]).toMatchObject({ role: 'user', text: 'How do I add a teacher?' });
    expect(result.current.chatMsgs[2]).toMatchObject({ role: 'ai', text: 'Sure, here is how.' });
  });

  it('ignores an empty message', async () => {
    const { result } = await renderHook(() => useSupportChat({ firstName: 'Priya', greeting: 'Hi there!', role: 'teacher', facts: [{ q: 'Q', a: 'A' }] }));
    await act(async () => result.current.sendSupportMessage('   '));
    expect(supportApi.sendChatMessage).not.toHaveBeenCalled();
    expect(result.current.chatMsgs).toHaveLength(1);
  });

  it('falls back to an error bubble when the service call fails', async () => {
    (supportApi.sendChatMessage as jest.Mock).mockRejectedValueOnce(new Error('network down'));
    const { result } = await renderHook(() => useSupportChat({ firstName: 'Priya', greeting: 'Hi there!', role: 'teacher', facts: [{ q: 'Q', a: 'A' }] }));
    await act(async () => result.current.sendSupportMessage('help'));
    expect(result.current.chatMsgs[2]).toMatchObject({ role: 'ai', text: 'Could not reach support. Please try again.' });
  });
});

describe('useSupportChat memory', () => {
  it('sends the earlier messages and shows them again next time', async () => {
    const opts = { firstName: 'Priya', greeting: 'Hi there!', email: 'P@x.com', role: 'teacher' };
    (supportApi.sendChatMessage as jest.Mock).mockResolvedValue('Go to Assignments.');
    const first = await renderHook(() => useSupportChat(opts));
    await act(async () => first.result.current.sendSupportMessage('How do I create one?'));
    await act(async () => first.result.current.sendSupportMessage('And then?'));
    expect(supportApi.sendChatMessage).toHaveBeenLastCalledWith('And then?', 'Priya', expect.objectContaining({
      history: [{ role: 'user', text: 'How do I create one?' }, { role: 'ai', text: 'Go to Assignments.' }],
    }));
    const again = await renderHook(() => useSupportChat(opts));
    await act(async () => {});
    expect(again.result.current.chatMsgs.map((m) => m.text)).toEqual([
      'Hi there!', 'How do I create one?', 'Go to Assignments.', 'And then?', 'Go to Assignments.',
    ]);
  });
});
