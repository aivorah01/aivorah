import { useRef, useState } from 'react';
import { submitTicket } from '../services/helpSupportService';

// Confirmation/validation messages are rendered as inline state, not
// Alert.alert() - react-native-web doesn't implement Alert.alert. Inline
// state works identically on every platform (same fix already applied to
// the Parent and Student Help Center screens).
export function useSupportTicket(email: string | undefined) {
  const [ticketVisible, setTicketVisible] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketError, setTicketError] = useState('');
  const [ticketSuccess, setTicketSuccess] = useState('');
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
      await submitTicket(email || '', subject, message);
      setTicketSubject('');
      setTicketMessage('');
      setTicketSuccess(`We'll respond to ${email || 'your email'} within 24 hours.`);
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
    ticketLoading, ticketError, ticketSuccess, handleSubmitTicket,
  };
}
