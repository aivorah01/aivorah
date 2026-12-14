import React, { useMemo, useState } from 'react';
import { Platform, ScrollView, Text, TextInput, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import type { AttendanceClass, AttendanceRecord } from '../../../../services/attendanceClient';
import { attendanceColor } from '../../../../theme/attendanceColors';
import { useAttendanceRange } from '../hooks/useAttendanceRange';
import { exportAttendanceCsv, exportAttendancePdf } from '../utils/attendanceExport';
import {
  attendanceRate, attendanceStatuses, countAttendance, dateLabel, formatRate, groupDate, monthRange,
  shiftDay, statusLabels, todayISO, totals, validRange, type TrendPeriod,
} from '../utils/attendanceUtils';
import { Action, AttendanceModal, type AttendanceUI } from './AttendanceControls';

function TrendChart({ rows, period, styles, colors }: AttendanceUI & { rows: AttendanceRecord[]; period: TrendPeriod }) {
  const trend = totals(rows, (row) => groupDate(row.date, period)).sort((a, b) => a.id.localeCompare(b.id));
  const points = trend.flatMap((point, index) => point.rate === null ? [] : [{
    x: trend.length === 1 ? 160 : 8 + index / (trend.length - 1) * 304, y: 12 + (100 - point.rate) * 0.95,
  }]);
  return <View style={styles.panel}>
    <Text style={styles.title}>Attendance trend</Text>
    {!points.length ? <Text style={styles.muted}>No rate available for this range.</Text> : <>
      <View accessible accessibilityLabel={`${period} attendance trend. ${trend.map((item) => `${item.id}: ${formatRate(item.rate)}`).join(', ')}`}>
        <Svg height={120} width="100%" viewBox="0 0 320 120" preserveAspectRatio="none">
          {[12, 59.5, 107].map((y) => <Line key={y} x1={8} x2={312} y1={y} y2={y} stroke={colors.borderColor} strokeWidth={1} />)}
          {points.length > 1 && <Polyline points={points.map(({ x, y }) => `${x},${y}`).join(' ')} fill="none" stroke={colors.accentGreen} strokeWidth={2} />}
          {points.length < 31 && points.map(({ x, y }) => <Circle key={x} cx={x} cy={y} r={3} fill={colors.accentGreen} />)}
        </Svg>
      </View>
      <View style={styles.footerRow}>
        <Text style={styles.muted}>{dateLabel(trend[0].id, { month: 'short', day: 'numeric' })}</Text>
        <Text style={styles.muted}>{dateLabel(trend[trend.length - 1].id, { month: 'short', day: 'numeric' })}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {trend.map((item) => <View key={item.id}>
          <Text style={styles.muted}>{dateLabel(item.id, period === 'monthly' ? { month: 'short', year: 'numeric' } : { month: 'short', day: 'numeric' })}</Text>
          <Text style={styles.label}>{formatRate(item.rate)}</Text>
        </View>)}
      </ScrollView>
    </>}
  </View>;
}

export default function AttendanceInsights({ selected, initialDate, reports, wide, styles, colors }: AttendanceUI & {
  selected: AttendanceClass; initialDate: string; reports: boolean; wide: boolean;
}) {
  const [range, setRange] = useState(() => monthRange(initialDate));
  const [inputs, setInputs] = useState(range);
  const [period, setPeriod] = useState<TrendPeriod>('daily');
  const [chosen, setChosen] = useState<{ id: string; name: string }>();
  const [showStudents, setShowStudents] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const { from, to } = range;
  const today = todayISO();
  const { data, loading, error, reload } = useAttendanceRange(selected, from, to);
  const records = data?.records;
  const byStudent = useMemo(() => totals(records || [], (row) => row.studentId)
    .sort((a, b) => a.name.localeCompare(b.name)), [records]);
  const reportStudents = [...new Map([...byStudent, ...(data?.students || [])].map((student) => [student.id, student])).values()]
    .sort((a, b) => a.name.localeCompare(b.name));
  const shown = chosen ? (records || []).filter((item) => item.studentId === chosen.id) : records || [];
  const counts = countAttendance(shown);
  const rate = attendanceRate(counts);
  const days = new Set(shown.map((item) => item.date)).size;
  const watch = byStudent.filter((item) => item.counts.absent >= 2 || item.counts.late >= 2);
  const valid = validRange(inputs.from, inputs.to);
  const ui = { styles, colors };

  function apply(next: { from: string; to: string }) {
    setInputs(next);
    setRange(next);
    setExportError('');
  }

  async function exportReport(format: 'csv' | 'pdf') {
    if (!shown.length || exporting) return;
    setExporting(true);
    setExportError('');
    const title = `${selected.label || `${selected.grade} ${selected.section}`} attendance${chosen ? ` - ${chosen.name}` : ''}`;
    const filename = `${title.replace(/[^\p{L}\p{N}-]+/gu, '-')}-${from}-${to}`;
    try {
      if (format === 'pdf') await exportAttendancePdf(shown, title, `${from} to ${to}`, filename);
      else await exportAttendanceCsv(shown, filename);
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : 'Could not export the report.');
    } finally {
      setExporting(false);
    }
  }

  return <>
    <View style={styles.panel}>
      <Text style={styles.title}>{reports ? 'Attendance reports' : 'Class analytics'}</Text>
      <View style={styles.toolbar}>
        <Action {...ui} label="This month" onPress={() => apply(monthRange(today))} />
        <Action {...ui} label="Last month" onPress={() => apply(monthRange(today, -1))} />
        <Action {...ui} label="Last 7 days" onPress={() => apply({ from: shiftDay(today, -6), to: today })} />
      </View>
      <View style={styles.toolbar}>
        {(['from', 'to'] as const).map((field) => <View key={field} style={{ flexGrow: 1, minWidth: 108, gap: 4 }}>
          <Text style={styles.label}>{field === 'from' ? 'Start date' : 'End date'}</Text>
          <TextInput accessibilityLabel={field === 'from' ? 'Start date' : 'End date'} style={styles.input}
            value={inputs[field]} onChangeText={(text) => setInputs((prev) => ({ ...prev, [field]: text }))}
            maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textDim} />
        </View>)}
        <Action {...ui} label="Apply date range" onPress={() => apply(inputs)} disabled={!valid} />
      </View>
      {!valid && <Text style={styles.errorText}>Use YYYY-MM-DD and choose a range of up to 366 days.</Text>}
      {!!data && <Text style={styles.muted}>Showing {from} to {to}</Text>}
    </View>
    {loading ? <Text style={styles.muted}>Loading attendance records…</Text> : error ? <View style={styles.panel}>
      <Text style={styles.errorText}>{error}</Text><Action {...ui} label="Retry" icon="refresh-cw" onPress={reload} />
    </View> : data && <>
      {reports && <View style={styles.panel}>
        <View style={styles.toolbar}>
          <Action {...ui} label={chosen?.name || 'Entire class'} icon="users" onPress={() => setShowStudents(true)} />
          <Action {...ui} label={Platform.OS === 'web' ? 'Download CSV' : 'Share CSV'} icon="download" onPress={() => { void exportReport('csv'); }} disabled={!shown.length || exporting} />
          {Platform.OS === 'web' && <Action {...ui} label="Download PDF" icon="file-text" onPress={() => { void exportReport('pdf'); }} disabled={!shown.length || exporting} />}
        </View>
        {!!exportError && <Text style={styles.errorText}>{exportError}</Text>}
      </View>}
      <View style={styles.statsContainer}>
        {[
          ['Overall attendance', formatRate(rate)], ['Days recorded', days], ['Students with records', chosen ? Number(!!shown.length) : byStudent.length],
          ['Attendance records', shown.length],
        ].map(([label, value]) => <View style={[styles.panel, { flexGrow: 1, flexBasis: 130 }]} key={label}>
          <Text style={styles.title}>{value}</Text><Text style={styles.muted}>{label}</Text>
        </View>)}
      </View>
      <Text style={styles.muted}>Late counts as half. Excused records are excluded from the attendance rate. Drafts are excluded from analytics and reports.</Text>
      {!shown.length ? <Text style={styles.muted}>No attendance recorded in this range.</Text> : <>
        <View style={wide ? styles.split : { gap: 12 }}>
          {!reports && <View style={wide ? { flex: 1, minWidth: 0, gap: 7 } : { gap: 7 }}>
            <View style={styles.toolbar}>
              {(['daily', 'weekly', 'monthly'] as const).map((option) => (
                <Action key={option} {...ui} primary={option === period} label={option.charAt(0).toUpperCase() + option.slice(1)} onPress={() => setPeriod(option)} />
              ))}
            </View>
            <TrendChart rows={shown} period={period} {...ui} />
          </View>}
          <View style={[styles.panel, wide && { flex: 1 }]}>
            <Text style={styles.title}>Attendance distribution</Text>
            <View style={[styles.progress, { flexDirection: 'row', height: 14 }]}>
              {attendanceStatuses.filter((status) => !!counts[status]).map((status) =>
                <View key={status} style={{ flex: counts[status], backgroundColor: attendanceColor(colors, status) }} />,
              )}
            </View>
            {attendanceStatuses.map((status) => <View style={styles.footerRow} key={status}>
              <Text style={[styles.label, { color: attendanceColor(colors, status) }]}>{statusLabels[status]}</Text>
              <Text style={styles.muted}>{counts[status]} · {formatRate(counts[status] / shown.length * 100)}</Text>
            </View>)}
          </View>
        </View>
        {!reports && <View style={styles.panel}>
          <Text style={styles.title}>Students to watch</Text>
          <Text style={styles.muted}>Two or more absences or late arrivals during this range.</Text>
          {watch.length === 0 && <Text style={styles.muted}>No repeated absences or late arrivals.</Text>}
          {watch.map((item) => <View style={[styles.footerRow, styles.dataRow]} key={item.id}>
            <Text style={styles.label}>{item.name} · {formatRate(item.rate)}</Text>
            <Text style={styles.muted}>{item.counts.absent} absent · {item.counts.late} late</Text>
          </View>)}
        </View>}
        <View style={styles.panel}>
          <Text style={styles.title}>{chosen ? 'Daily attendance' : 'Student attendance'}</Text>
          {chosen ? shown.map((row) => <View key={row.date} style={[styles.footerRow, styles.dataRow]}>
            <Text style={styles.label}>{dateLabel(row.date)}</Text><Text style={styles.muted}>{statusLabels[row.status]}</Text>
          </View>) : byStudent.map((row) => <View key={row.id} style={[styles.footerRow, styles.dataRow]}>
            <View><Text style={styles.label}>{row.name} · {formatRate(row.rate)}</Text>{!!row.identifier && <Text style={styles.muted}>{row.identifier}</Text>}</View>
            <Text style={styles.muted}>P {row.counts.present} · A {row.counts.absent} · L {row.counts.late} · E {row.counts.excused}</Text>
          </View>)}
        </View>
      </>}
    </>}
    {showStudents && <AttendanceModal {...ui} title="Report for" onClose={() => setShowStudents(false)}>
      <ScrollView contentContainerStyle={{ gap: 6 }}>
        <Action {...ui} label="Entire class" onPress={() => { setChosen(undefined); setShowStudents(false); }} />
        {reportStudents.map((student) => <Action key={student.id} {...ui} label={student.identifier ? `${student.name} · ${student.identifier}` : student.name}
          onPress={() => { setChosen({ id: student.id, name: student.name }); setShowStudents(false); }} />)}
      </ScrollView>
    </AttendanceModal>}
  </>;
}
