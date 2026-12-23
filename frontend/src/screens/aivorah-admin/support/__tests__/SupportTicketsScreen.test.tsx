import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import SupportTicketsScreen from '../SupportTicketsScreen';
import * as api from '../../../../features/support/supportApi';
import { lightColors } from '../../../../theme';

jest.mock('../../../../features/support/supportApi');
// Runs the page's refresh when the test asks for it.
let mockRefresh: () => unknown = () => {};
jest.mock('../../../../hooks/usePollWhileFocused', () => ({ usePollWhileFocused: (fn: () => unknown) => { mockRefresh = fn; } }));
jest.mock('../../../../context/ThemeContext', () => ({ useTheme: () => ({ colors: jest.requireActual('../../../../theme').lightColors }) }));
jest.mock('../../../../components/common/Header', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../../components/common/ScreenLayout', () => ({ __esModule: true, default: ({ children }: any) => children }));

const ticket: api.Ticket = {
  id: 't1', number: 7, subject: 'Login', status: 'open', createdAt: '2026-12-22T10:00:00Z', updatedAt: '2026-12-22T10:00:00Z',
  messages: [{ id: 'm1', from: 'user', body: 'It broke', createdAt: '2026-12-22T10:00:00Z' }],
  user: { name: 'Tara', email: 'tara@s.test', role: 'teacher', school: 'Alpha' },
};

test('the team opens a ticket, replies and sees it answered', async () => {
  expect(lightColors).toBeTruthy();
  (api.listAllTickets as jest.Mock).mockResolvedValue([ticket]);
  (api.replyAsTeam as jest.Mock).mockResolvedValue({ ...ticket, status: 'answered', messages: [...ticket.messages, { id: 'm2', from: 'team', body: 'Fixed', createdAt: ticket.createdAt }] });
  await render(<SupportTicketsScreen />);
  await fireEvent.press(await screen.findByLabelText('Ticket 7, Login, Open'));
  expect(screen.getByText('It broke')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Write a reply'), 'Fixed');
  await fireEvent.press(screen.getByText('Send reply'));
  await waitFor(() => expect(screen.getByLabelText('Ticket 7, Login, Answered')).toBeTruthy());
  expect(api.replyAsTeam).toHaveBeenCalledWith('t1', 'Fixed');
  expect(screen.getByText('Fixed')).toBeTruthy();
  expect(api.markSeenAsTeam).toHaveBeenCalledWith('t1');
  expect(screen.getByLabelText('Sent')).toBeTruthy();

  // The answered ticket stays under "Open" and its ticks keep up; a new open ticket joins, a closed one does not.
  const seen = { deliveredAt: ticket.createdAt, seenAt: ticket.createdAt };
  (api.listAllTickets as jest.Mock).mockResolvedValue([
    { ...ticket, id: 't3', number: 9, status: 'closed' }, { ...ticket, id: 't2', number: 8, subject: 'New' },
    { ...ticket, status: 'answered', messages: [{ ...ticket.messages[0], ...seen }, { id: 'm2', from: 'team', body: 'Fixed', createdAt: ticket.createdAt, ...seen }] },
  ]);
  await act(async () => { await mockRefresh(); });
  expect(screen.getByLabelText('Seen')).toBeTruthy();
  expect(screen.getByLabelText('Ticket 8, New, Open')).toBeTruthy();
  expect(screen.queryByTestId('ticket-9')).toBeNull();
});

test('a failed load says so and can be retried', async () => {
  (api.listAllTickets as jest.Mock).mockRejectedValueOnce(new Error('Support is down')).mockResolvedValueOnce([]);
  await render(<SupportTicketsScreen />);
  expect(await screen.findByText('Support is down')).toBeTruthy();
  await fireEvent.press(screen.getByText(/try again|retry/i));
  expect(await screen.findByText('No open tickets.')).toBeTruthy();
});
