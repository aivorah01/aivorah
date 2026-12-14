import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import type { AttendanceClass, AttendanceState } from '../../../../services/attendanceClient';
import { useAttendanceRange } from '../hooks/useAttendanceRange';
import { attendanceStatuses, dateLabel, formatRate, monthRange, statusLabels, totals } from '../utils/attendanceUtils';
import { Action, AttendanceCalendar, type AttendanceUI } from './AttendanceControls';

const STATES: Record<AttendanceState, string> = {
  unmarked: 'Unmarked', draft: 'Draft saved', recorded: 'Saved record', submitted: 'Submitted',
};

export default function AttendanceHistory({ selected, initialDate, wide, onOpen, styles, colors }: AttendanceUI & {
  selected: AttendanceClass; initialDate: string; wide: boolean; onOpen: (date: string) => void;
}) {
  const [day, setDay] = useState(initialDate);
  const [month, setMonth] = useState(() => monthRange(initialDate).from);
  const { from, to } = monthRange(month);
  const { data, loading, error, reload } = useAttendanceRange(selected, from, to);
  const saved = useMemo(() => {
    const byDate = new Map(data?.days.map((item) => [item.date, item]));
    const submitted = totals(data?.records || [], (row) => row.date);
    const dates = new Set([...byDate.keys(), ...submitted.map((entry) => entry.id)]);
    const byTotal = new Map(submitted.map((entry) => [entry.id, entry]));
    return [...dates].sort().reverse().map((date) => {
      const entry = byDate.get(date);
      const records = byTotal.get(date);
      return {
        date, state: entry?.state ?? 'recorded',
        counts: entry?.draftCounts ?? records?.counts,
        unmarked: entry?.draftCounts?.unmarked ?? 0,
        rate: entry?.state === 'draft' ? null : records?.rate ?? null,
      };
    });
  }, [data]);
  const selectedDay = saved.find((item) => item.date === day);
  const dailyRecords = selectedDay?.state === 'draft' ? [] : data?.records.filter((item) => item.date === day) || [];
  const ui = { styles, colors };
  return <>
    <View style={wide ? styles.split : { gap: 12 }}>
      <View style={wide ? { flex: 1 } : undefined}>
        <AttendanceCalendar {...ui} date={day} month={month}
          markers={Object.fromEntries(saved.map((item) => [item.date, item.state === 'draft' ? colors.accentYellow : colors.accentGreen]))}
          onMonth={(next) => { setMonth(next); setDay(next); }} onDate={setDay} />
      </View>
      <View style={[styles.panel, wide && { flex: 1 }]}>
        <Text style={styles.title}>{dateLabel(day)}</Text>
        {loading ? <Text style={styles.muted}>Loading attendance history…</Text> : error ? <>
          <Text style={styles.errorText}>{error}</Text>
          <Action {...ui} label="Retry" icon="refresh-cw" onPress={reload} />
        </> : selectedDay ? <>
          <Text style={styles.label}>{STATES[selectedDay.state]}</Text>
          <View style={styles.toolbar}>
            {attendanceStatuses.map((status) => (
              <Text key={status} style={styles.muted}>{statusLabels[status]} {selectedDay.counts?.[status] ?? 0}</Text>
            ))}
            {selectedDay.state === 'draft' && <Text style={styles.muted}>Unmarked {selectedDay.unmarked}</Text>}
          </View>
          {selectedDay.state === 'submitted' && !data?.canCorrect && <Text style={styles.muted}>Submitted attendance is locked for teachers.</Text>}
          <Action {...ui} label={selectedDay.state === 'draft' ? 'Open draft' : selectedDay.state === 'submitted' && !data?.canCorrect ? 'View attendance' : 'Review or correct'}
            icon="external-link" onPress={() => onOpen(day)} />
        </> : <Text style={styles.muted}>No attendance saved for this date.</Text>}
      </View>
    </View>
    {!!dailyRecords.length && <View style={styles.panel}>
      <Text style={styles.title}>Students on {dateLabel(day, { day: 'numeric', month: 'short' })}</Text>
      {dailyRecords.map((record) => <View key={record.studentId} style={[styles.footerRow, styles.dataRow]}>
        <Text style={styles.label}>{record.name}</Text><Text style={styles.muted}>{statusLabels[record.status]}</Text>
      </View>)}
    </View>}
    {!loading && !error && <View style={styles.panel}>
      <Text style={styles.title}>Saved days this month</Text>
      {saved.length === 0 && <Text style={styles.muted}>There are no saved days this month.</Text>}
      {saved.map((item) => (
        <TouchableOpacity key={item.date} style={[styles.footerRow, styles.dataRow]} accessibilityRole="button"
          accessibilityLabel={`View ${dateLabel(item.date)}`} onPress={() => setDay(item.date)}>
          <Text style={styles.label}>{dateLabel(item.date)}</Text>
          <Text style={styles.muted}>{STATES[item.state]}{item.rate !== null ? ` · ${formatRate(item.rate)}` : ''}</Text>
        </TouchableOpacity>
      ))}
    </View>}
  </>;
}
