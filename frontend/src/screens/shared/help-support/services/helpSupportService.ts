import HELP_SERVICE_URL from '../../../../config/helpServiceUrl';

// Moved off the monolith (SERVER_URL) onto aivorah-help-center-service,
// matching the Parent and Student Help Center migrations — same two
// stateless routes, no Supabase dependency.

export async function sendChatMessage(message: string, userName: string): Promise<string> {
  const res = await fetch(`${HELP_SERVICE_URL}/help/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, userName }),
  });
  const data = await res.json();
  if (!res.ok || typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new Error('Could not reach support. Please try again.');
  }
  return data.reply;
}

export async function submitTicket(email: string, subject: string, message: string): Promise<void> {
  const res = await fetch(`${HELP_SERVICE_URL}/help/ticket`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, subject, message }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.error || 'Could not submit ticket.');
}
