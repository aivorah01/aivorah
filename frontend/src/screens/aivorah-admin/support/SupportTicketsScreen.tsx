import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import TicketThread from '../../../features/support/TicketThread';
import { listAllTickets, replyAsTeam, setTicketStatus, type Ticket, type TicketStatus } from '../../../features/support/supportApi';
import { makeStyles } from '../current-affairs/styles';
import { LoadState, Segment } from '../current-affairs/components/ui';

type Filter = TicketStatus | 'all';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'open', label: 'Open' }, { value: 'answered', label: 'Answered' }, { value: 'closed', label: 'Closed' }, { value: 'all', label: 'All' },
];

/** Help Center tickets from every role: the Aivorah team reads, replies and closes them here. */
export default function SupportTicketsScreen({ navigation }: any) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [filter, setFilter] = useState<Filter>('open');
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState('');
  const latest = useRef(0);

  const load = useCallback(async (which: Filter) => {
    const mine = ++latest.current;
    setTickets(null);
    setError('');
    try {
      const list = await listAllTickets(which === 'all' ? undefined : which);
      if (mine === latest.current) setTickets(list);
    } catch (err: any) {
      if (mine === latest.current) setError(err?.message || 'Could not load tickets.');
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when the filter changes
  useEffect(() => { void load(filter); }, [load, filter]);

  // An answered ticket stays on screen until the filter changes, so the reply can be checked.
  const replace = (t: Ticket) => setTickets((prev) => (prev || []).map((x) => (x.id === t.id ? t : x)));

  return (
    <ScreenLayout>
      <View style={styles.screen}>
        <Header title="Support" subtitle="Tickets from students, parents, teachers and schools. Your reply appears in their Help Center and notifications." onMenuPress={() => navigation?.openDrawer?.()} />
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Segment styles={styles} testID="support-filter" options={FILTERS} value={filter} onChange={setFilter} />
          <LoadState styles={styles} loading={!tickets && !error} error={error} onRetry={() => { void load(filter); }} color={colors.accentYellow} />
          {tickets && !tickets.length && <Text style={styles.message}>No {filter === 'all' ? '' : `${filter} `}tickets.</Text>}
          {tickets?.map((t) => (
            <TicketThread key={t.id} ticket={t} colors={colors} team
              onReply={async (message) => replace(await replyAsTeam(t.id, message))}
              onStatus={async (status) => replace(await setTicketStatus(t.id, status))} />
          ))}
        </ScrollView>
      </View>
    </ScreenLayout>
  );
}
