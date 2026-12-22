import { useRef, useState } from 'react';
import { submitTicket } from './supportApi';

/**
 * The ticket form used by every role's Help Center. Messages are shown inline,
 * not with Alert.alert(), which does nothing on the web.
 */
export function useSupportTicket(email: string | undefined) {
  const [ticketVisible, setTicketVisible] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketError, setTicketError] = useState('');
  const [ticketSuccess, setTicketSuccess] = useState('');
  // Goes up after each saved ticket, so "My tickets" reloads.
  const [ticketsVersion, setTicketsVersion] = useState(0);
  const submitting = useRef(false);

  function openTicket() {
    setTicketError('');
    setTicketSuccess('');
    setTicketVisible(true);
  }

  async function handleSubmitTicket() {
    if (submitting.current || ticketSuccess) return;
    const subject = ticketSubject.trim();
    const message = ticketMessage.trim();
    setTicketError('');
    if (!subject) { setTicketError('Please enter a subject.'); return; }
    if (!message) { setTicketError('Please describe your issue.'); return; }
    submitting.current = true;
    setTicketLoading(true);
    try {
      const number = await submitTicket(email || '', subject, message);
      setTicketSubject('');
      setTicketMessage('');
      setTicketSuccess(number
        ? `Your ticket is #${number}. Our reply will appear under My tickets and in your notifications.`
        : `We'll respond to ${email || 'your email'} within 24 hours.`);
      setTicketsVersion((v) => v + 1);
    } catch (err: any) {
      setTicketError(err?.message || 'Please try again.');
    } finally {
      submitting.current = false;
      setTicketLoading(false);
    }
  }

  return {
    ticketVisible, openTicket, closeTicket: () => setTicketVisible(false),
    ticketSubject, setTicketSubject, ticketMessage, setTicketMessage,
    ticketLoading, ticketError, ticketSuccess, handleSubmitTicket, ticketsVersion,
  };
}
