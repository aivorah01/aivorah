import * as supportApi from '../supportApi';
import HELP_SERVICE_URL from '../../../config/helpServiceUrl';

global.fetch = jest.fn();

describe('supportApi', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('sendChatMessage', () => {
    it('POSTs to the help-center chat endpoint and returns the reply', async () => {
      (fetch as jest.Mock).mockResolvedValueOnce({ ok: true, json: jest.fn().mockResolvedValue({ reply: 'Hi there!' }) });
      const reply = await supportApi.sendChatMessage('How do I add a teacher?', 'Priya');
      expect(fetch).toHaveBeenCalledWith(`${HELP_SERVICE_URL}/help/chat`, expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ message: 'How do I add a teacher?', userName: 'Priya' }),
      }));
      expect(reply).toBe('Hi there!');
    });

    it.each([true, false])('rejects unusable replies and HTTP failures (ok=%s)', async (ok) => {
      (fetch as jest.Mock).mockResolvedValueOnce({ ok, json: jest.fn().mockResolvedValue(ok ? {} : { reply: 'Unexpected reply' }) });
      await expect(supportApi.sendChatMessage('hello', 'Priya')).rejects.toThrow('Could not reach support.');
    });
  });

  describe('submitTicket', () => {
    it('POSTs to the ticket endpoint and resolves on success', async () => {
      (fetch as jest.Mock).mockResolvedValueOnce({ ok: true, json: jest.fn().mockResolvedValue({ success: true }) });
      await expect(supportApi.submitTicket('t@test.com', 'Subject', 'Message')).resolves.toBeNull();
      expect(fetch).toHaveBeenCalledWith(`${HELP_SERVICE_URL}/help/ticket`, expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 't@test.com', subject: 'Subject', message: 'Message' }),
      }));
    });

    it('throws the server-provided error when the request fails', async () => {
      (fetch as jest.Mock).mockResolvedValueOnce({ ok: false, json: jest.fn().mockResolvedValue({ error: 'Email service not configured.' }) });
      await expect(supportApi.submitTicket('t@test.com', 'Subject', 'Message'))
        .rejects.toThrow('Email service not configured.');
    });

    it('throws a generic error when the response body cannot be parsed', async () => {
      (fetch as jest.Mock).mockResolvedValueOnce({ ok: false, json: jest.fn().mockRejectedValue(new Error('bad json')) });
      await expect(supportApi.submitTicket('t@test.com', 'Subject', 'Message'))
        .rejects.toThrow('Could not submit ticket.');
    });
  });
});
