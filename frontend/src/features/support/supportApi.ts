// Help Center: the AI chat, and support tickets with their replies.
import HELP_SERVICE_URL from '../../config/helpServiceUrl';
import MESSAGES_SERVER_URL from '../../config/messagesServerUrl';

export type TicketStatus = 'open' | 'answered' | 'closed';
export interface TicketMessage { id: string; from: 'user' | 'team'; body: string; createdAt: string; teamEmail?: string; deliveredAt?: string | null; seenAt?: string | null }
export interface Ticket {
  id: string;
  number: number;
  subject: string;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  messages: TicketMessage[];
  /** Only for the Aivorah team. */
  user?: { name: string; email: string; role: string; school: string };
}

export interface ChatContext {
  role?: string;
  /** The conversation so far, oldest first. */
  history?: { role: 'ai' | 'user'; text: string }[];
  /** The answers on this user's help page: the assistant only uses these. */
  facts?: { q: string; a: string }[];
}

export async function sendChatMessage(message: string, userName: string, context: ChatContext = {}): Promise<string> {
  const res = await fetch(`${HELP_SERVICE_URL}/help/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, userName, ...context }),
  });
  const data = await res.json();
  if (!res.ok || typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new Error('Could not reach support. Please try again.');
  }
  return data.reply;
}

/** Returns the ticket number, or null when it could only be emailed. The sign-in is added by authFetch. */
export async function submitTicket(email: string, subject: string, message: string): Promise<number | null> {
  const res = await fetch(`${HELP_SERVICE_URL}/help/ticket`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, subject, message }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.error || 'Could not submit ticket.');
  return typeof data.ticketNumber === 'number' ? data.ticketNumber : null;
}

// services/authFetch.ts adds the sign-in to these calls.
async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${MESSAGES_SERVER_URL}/support${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any)?.error || 'Could not load support tickets.');
  return data as T;
}

const one = (path: string, body: unknown) => call<{ ticket: Ticket }>(path, body).then((d) => d.ticket);

export const listMyTickets = () => call<{ tickets: Ticket[] }>('/tickets').then((d) => d.tickets);
export const replyToMyTicket = (id: string, message: string) => one(`/tickets/${id}/messages`, { message });
export const markMyTicketSeen = (id: string) => call<unknown>(`/tickets/${id}/seen`, {});
export const closeMyTicket = (id: string) => one(`/tickets/${id}/close`, {});

export const listAllTickets = (status?: TicketStatus) =>
  call<{ tickets: Ticket[] }>(`/admin/tickets${status ? `?status=${status}` : ''}`).then((d) => d.tickets);
export const replyAsTeam = (id: string, message: string) => one(`/admin/tickets/${id}/messages`, { message });
export const markSeenAsTeam = (id: string) => call<unknown>(`/admin/tickets/${id}/seen`, {});
export const setTicketStatus = (id: string, status: TicketStatus) => one(`/admin/tickets/${id}/status`, { status });
