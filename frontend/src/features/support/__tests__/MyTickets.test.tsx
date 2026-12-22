import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import MyTickets from '../MyTickets';
import * as api from '../supportApi';
import { studentLightColors as colors } from '../../../theme';

jest.mock('../supportApi');

const at = '2026-12-22T10:00:00Z';
const ticket: api.Ticket = {
  id: 't1', number: 7, subject: 'Login', status: 'answered', createdAt: at, updatedAt: at,
  messages: [{ id: 'm1', from: 'user', body: 'It broke', createdAt: at }, { id: 'm2', from: 'team', body: 'Try now', createdAt: at }],
};

test('shows the saved ticket with the reply, and lets the person answer and close it', async () => {
  (api.listMyTickets as jest.Mock).mockResolvedValue([ticket]);
  (api.replyToMyTicket as jest.Mock).mockRejectedValueOnce(new Error('No connection')).mockResolvedValueOnce({ ...ticket, status: 'open' });
  (api.closeMyTicket as jest.Mock).mockResolvedValue({ ...ticket, status: 'closed' });
  await render(<MyTickets colors={colors} />);
  await fireEvent.press(await screen.findByLabelText('Ticket 7, Login, Answered'));
  expect(screen.getByText('Try now')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Write a reply'), 'Still broken');
  await fireEvent.press(screen.getByText('Send reply'));
  expect(await screen.findByText('No connection')).toBeTruthy();
  expect(screen.getByDisplayValue('Still broken')).toBeTruthy(); // kept when it could not be sent
  await fireEvent.press(screen.getByText('Send reply'));
  await waitFor(() => expect(screen.getByLabelText('Ticket 7, Login, Waiting for reply')).toBeTruthy());
  expect(screen.queryByDisplayValue('Still broken')).toBeNull();

  await fireEvent.press(screen.getByText('Close ticket'));
  await waitFor(() => expect(screen.getByLabelText('Ticket 7, Login, Closed')).toBeTruthy());
});

test('says when there are none, reloads after a new ticket, and offers a retry on failure', async () => {
  (api.listMyTickets as jest.Mock).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([ticket]);
  const view = await render(<MyTickets colors={colors} version={0} />);
  expect(await screen.findByText(/^You have no tickets yet/)).toBeTruthy();
  await view.rerender(<MyTickets colors={colors} version={1} />);
  await fireEvent.press(await screen.findByText('Try again'));
  expect(await screen.findByLabelText('Ticket 7, Login, Answered')).toBeTruthy();
});
