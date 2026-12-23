import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { AppColors } from '../../theme';
import { usePollWhileFocused } from '../../hooks/usePollWhileFocused';
import { closeMyTicket, listMyTickets, markMyTicketSeen, replyToMyTicket, type Ticket } from './supportApi';
import TicketThread from './TicketThread';

const REFRESH_MS = 8000;

/** "My tickets" on every role's Help Center: saved tickets, the team's replies, and answering back. */
export default function MyTickets({ colors, version = 0, titleStyle }: {
  colors: AppColors;
  /** Change it to reload (useSupportTicket's ticketsVersion). */
  version?: number;
  titleStyle?: any;
}) {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setTickets(await listMyTickets());
      setError('');
    } catch {
      setError('Could not load your tickets.');
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server on open and after a new ticket
  useEffect(() => { void load(); }, [load, version]);

  // Goes up with each reply or close, so a refresh that started before it is dropped.
  const changes = useRef(0);
  const replace = (t: Ticket) => {
    changes.current += 1;
    setTickets((prev) => (prev || []).map((x) => (x.id === t.id ? t : x)));
  };

  // New replies and ticks appear without reopening the page.
  usePollWhileFocused(async () => {
    if (!tickets?.length) return;
    const before = changes.current;
    try {
      const list = await listMyTickets();
      if (before === changes.current) setTickets(list);
    } catch { /* keep what is shown; the next refresh tries again */ }
  }, REFRESH_MS);

  return (
    <View testID="my-tickets" style={styles.section}>
      <Text accessibilityRole="header" style={titleStyle}>My tickets</Text>
      {error ? (
        <View style={styles.row}>
          <Text accessibilityRole="alert" style={{ color: colors.textMuted, fontSize: 14 }}>{error}</Text>
          <TouchableOpacity accessibilityRole="button" style={styles.retry} onPress={() => { void load(); }}>
            <Text style={{ color: colors.primary || colors.accentYellow, fontWeight: '700' }}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : !tickets ? (
        <Text style={{ color: colors.textMuted, fontSize: 14 }}>Loading your tickets…</Text>
      ) : !tickets.length ? (
        <Text style={{ color: colors.textMuted, fontSize: 14 }}>You have no tickets yet. When you submit one, it stays here with our reply.</Text>
      ) : tickets.map((t) => (
        <TicketThread key={t.id} ticket={t} colors={colors}
          onSeen={() => markMyTicketSeen(t.id)}
          onReply={async (message) => replace(await replyToMyTicket(t.id, message))}
          onStatus={t.status === 'closed' ? undefined : async () => replace(await closeMyTicket(t.id))} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  retry: { minHeight: 44, justifyContent: 'center' },
});
