import React from 'react';
import { View, Text } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AttendanceUI } from './AttendanceControls';
import { attendanceTone } from '../../../../theme/attendanceColors';

const CARDS = [
  { key: 'present', label: 'Present', icon: 'check-circle' },
  { key: 'absent', label: 'Absent', icon: 'x-circle' },
  { key: 'late', label: 'Late', icon: 'clock' },
  { key: 'excused', label: 'Excused', icon: 'calendar' },
  { key: 'unmarked', label: 'Unmarked', icon: 'minus-circle' },
] as const;

export default function StatsRow({ stats, compact, styles, colors }: AttendanceUI & {
  stats: { present: number; absent: number; late: number; excused: number; unmarked: number; total: number };
  compact: boolean;
}) {
  const marked = stats.total - stats.unmarked;
  const completion = stats.total ? Math.round(marked / stats.total * 100) : 0;
  return (
    <View style={styles.panel}>
      <View style={styles.statsContainer}>
      <View style={[styles.statCard, compact && styles.statCardCompact, { backgroundColor: colors.cardDark, borderColor: colors.borderColor }]}>
        <View style={styles.actionsBar}><Feather name="users" size={15} color={colors.textMuted} /><Text style={[styles.statValue, { color: colors.textMain }]}>{stats.total}</Text></View>
        <Text style={[styles.statLabel, { color: colors.textMuted }]}>Total students</Text>
      </View>
      {CARDS.map((c) => {
        const t = attendanceTone(colors, c.key);
        return (
          <View key={c.key} testID={`attendance-stat-card-${c.key}`} style={[styles.statCard, compact && styles.statCardCompact, { backgroundColor: t.bg, borderColor: t.border }]}>
            <View style={styles.actionsBar}>
              <Feather name={c.icon} size={15} color={t.fg} />
              <Text testID={`attendance-stat-${c.key}`} style={[styles.statValue, { color: t.fg }]}>{stats[c.key]}</Text>
            </View>
            <Text style={[styles.statLabel, { color: t.fg }]}>{c.label}</Text>
            {!!stats.total && <Text style={[styles.statLabel, { color: colors.textMuted }]}>{Number((stats[c.key] / stats.total * 100).toFixed(1))}% of class</Text>}
          </View>
        );
      })}
      </View>
      <View style={styles.footerRow}>
        <Text style={styles.label}>Attendance marked</Text>
        <Text style={styles.label}>{marked} / {stats.total} students · {completion}%</Text>
      </View>
      <View style={styles.progress} accessibilityRole="progressbar" accessibilityLabel="Attendance completion"
        accessibilityValue={{ min: 0, max: 100, now: completion }}>
        <View style={[styles.progressFill, { width: `${completion}%` }]} />
      </View>
    </View>
  );
}
