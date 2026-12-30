import React from 'react';
import { View, Text } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import type { StudentStats } from '../types';

interface Props {
  stats: StudentStats;
  /** The list has not arrived yet: show no numbers, since 0 would look like a real count. */
  loading?: boolean;
  colors: AppColors;
  gold: string;
  styles: any;
}

export default function StudentStatsRow({ stats, loading = false, colors, gold, styles }: Props) {
  return (
    <View style={styles.statsRow}>
      {[
        { label: 'Total Students', key: 'total', value: stats.total, color: colors.accentGreen, icon: 'users' },
        { label: 'Active Today', key: 'active-today', value: stats.activeToday, color: colors.accentBlue, icon: 'check-circle' },
        { label: 'Needs Attention', key: 'need-attention', value: stats.attention, color: colors.accentRed, icon: 'alert-circle' },
        { label: 'Average Progress', key: 'avg-progress', value: stats.avgProgress === null ? '—' : `${stats.avgProgress}%`, color: colors.accentCyan, icon: 'trending-up' },
        { label: 'Best Streak', key: 'best-streak', value: stats.bestStreak === null ? '—' : `${stats.bestStreak}d`, color: gold, icon: 'zap' },
      ].map((s) => (
        <View key={s.key} testID={`teacher-students-stat-${s.key}`} style={[styles.statCard, { backgroundColor: `${s.color}16` }]}>
          <View style={[styles.statIcon, { backgroundColor: `${s.color}22` }]}><Feather name={s.icon as React.ComponentProps<typeof Feather>['name']} size={19} color={s.color} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.statValue}>{loading ? '…' : s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}
