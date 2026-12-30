import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { radius } from '../../theme';
import type { AppColors } from '../../theme';
import MessageTicks from './MessageTicks';
import type { Ticket, TicketStatus } from './supportApi';

const STATUS_FOR_USER: Record<TicketStatus, string> = { open: 'Waiting for reply', answered: 'Answered', closed: 'Closed' };
const STATUS_FOR_TEAM: Record<TicketStatus, string> = { open: 'Open', answered: 'Answered', closed: 'Closed' };

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** One ticket: a row that opens into its messages, a reply box and close / reopen. */
export default function TicketThread({ ticket, colors, team = false, onReply, onStatus, onSeen }: {
  ticket: Ticket;
  colors: AppColors;
  /** True on the Aivorah team's page. */
  team?: boolean;
  onReply: (message: string) => Promise<void>;
  onStatus?: (status: TicketStatus) => Promise<void>;
  /** The other side's messages are on screen. */
  onSeen: () => Promise<unknown>;
}) {
  const s = makeStyles(colors);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const accent = colors.primary || colors.accentYellow;
  const label = (team ? STATUS_FOR_TEAM : STATUS_FOR_USER)[ticket.status];

  const markSeen = useRef(onSeen);
  useEffect(() => { markSeen.current = onSeen; });
  // Runs again after each refresh until the server has saved it, so a failed call is retried.
  useEffect(() => {
    const unseen = ticket.messages.some((m) => (m.from === 'team') !== team && !m.seenAt);
    if (open && unseen) Promise.resolve(markSeen.current()).catch(() => {});
  }, [open, team, ticket.messages]);

  async function act(work: () => Promise<void>, done?: () => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await work(); done?.(); } catch (err: any) { setError(err?.message || 'Please try again.'); } finally { setBusy(false); }
  }

  return (
    <View style={s.card} testID={`ticket-${ticket.number}`}>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel={`Ticket ${ticket.number}, ${ticket.subject}, ${label}`} style={s.head} onPress={() => setOpen(!open)}>
        <View style={s.headCopy}>
          <Text style={s.subject}>#{ticket.number} · {ticket.subject}</Text>
          {ticket.user && (
            <Text style={s.meta}>{[ticket.user.name, ticket.user.role.replace(/_/g, ' '), ticket.user.school, ticket.user.email].filter(Boolean).join(' · ')}</Text>
          )}
          <Text style={s.meta}>{when(ticket.updatedAt)}</Text>
        </View>
        <Text style={[s.status, ticket.status === (team ? 'open' : 'answered') && { color: accent, borderColor: accent }]}>{label}</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
      </TouchableOpacity>

      {open && (
        <View style={s.body}>
          {ticket.messages.map((m) => {
            const mine = (m.from === 'team') === team;
            return (
              <View key={m.id} style={[s.bubble, mine && s.bubbleMine]}>
                <Text style={s.meta}>{mine ? 'You' : m.from === 'team' ? 'Aivorah support' : ticket.user?.name || 'User'} · {when(m.createdAt)}</Text>
                <Text style={s.text} selectable>{m.body}</Text>
                {mine && <View style={s.ticks}><MessageTicks message={m} color={colors.textMuted} /></View>}
              </View>
            );
          })}
          <TextInput accessibilityLabel="Write a reply" placeholder="Write a reply..." placeholderTextColor={colors.textDim}
            style={s.input} value={text} onChangeText={setText} multiline maxLength={5000} editable={!busy} />
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          <View style={s.actions}>
            {onStatus && (
              <TouchableOpacity accessibilityRole="button" disabled={busy} style={s.button}
                onPress={() => act(() => onStatus(ticket.status === 'closed' ? 'open' : 'closed'))}>
                <Text style={s.buttonText}>{ticket.status === 'closed' ? 'Reopen' : 'Close ticket'}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity accessibilityRole="button" disabled={busy || !text.trim()} accessibilityState={{ disabled: busy || !text.trim(), busy }}
              style={[s.button, { backgroundColor: accent, borderColor: accent }, (busy || !text.trim()) && s.disabled]}
              onPress={() => act(() => onReply(text.trim()), () => setText(''))}>
              <Text style={[s.buttonText, { color: colors.onPrimary || '#fff' }]}>{busy ? 'Sending…' : 'Send reply'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const makeStyles = (c: AppColors) => StyleSheet.create({
  card: { backgroundColor: c.cardDark, borderWidth: 1, borderColor: c.borderColor, borderRadius: radius.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10 },
  headCopy: { flex: 1, minWidth: 0, gap: 2 },
  subject: { fontSize: 15, fontWeight: '700', color: c.textMain },
  meta: { fontSize: 12, color: c.textMuted },
  status: { fontSize: 12, fontWeight: '700', color: c.textMuted, borderWidth: 1, borderColor: c.borderColor, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 },
  body: { gap: 10, padding: 14, borderTopWidth: 1, borderTopColor: c.borderColor },
  bubble: { alignSelf: 'flex-start', maxWidth: '88%', gap: 3, padding: 11, borderRadius: 12, borderWidth: 1, borderColor: c.borderColor, backgroundColor: c.bgDark },
  bubbleMine: { alignSelf: 'flex-end' },
  text: { fontSize: 14, lineHeight: 21, color: c.textMain },
  ticks: { alignSelf: 'flex-end' },
  input: { minHeight: 64, borderWidth: 1, borderColor: c.borderColor, borderRadius: 10, padding: 11, fontSize: 16, color: c.textMain, textAlignVertical: 'top' },
  error: { fontSize: 13, color: c.accentRed || '#ef4444' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: c.borderColor },
  buttonText: { fontSize: 14, fontWeight: '700', color: c.textMain },
  disabled: { opacity: 0.55 },
});
