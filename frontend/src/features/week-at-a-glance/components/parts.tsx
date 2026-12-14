// Small shared pieces of Week at a Glance: state boxes, selector chips and
// the role-specific summary lines.
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import ActivityIndicator from '../../../components/common/AivorahLoader';
import { fonts, radius, spacing } from '../../../theme';
import type { AppColors } from '../../../theme';
import type { StudentSummary, TeacherSummary, WeekAtAGlance } from '../api/weekAtAGlanceApi';

type FeatherName = React.ComponentProps<typeof Feather>['name'];

export function StateBox({ kind, message, onRetry, colors, actionLabel, onAction }: {
  kind: 'loading' | 'error' | 'empty';
  message?: string;
  onRetry?: () => void;
  actionLabel?: string;
  onAction?: () => void;
  colors: AppColors;
}) {
  const s = stateStyles(colors);
  if (kind === 'loading') {
    return (
      <View style={s.box} testID="wag-loading">
        <ActivityIndicator size="large" color={colors.accentYellow} />
        <Text style={s.text}>{message || 'Loading your week…'}</Text>
      </View>
    );
  }
  const isError = kind === 'error';
  return (
    <View style={s.box} testID={isError ? 'wag-error' : 'wag-empty'} accessibilityRole={isError ? 'alert' : undefined}>
      <Feather name={isError ? 'alert-circle' : 'calendar'} size={22} color={isError ? colors.accentRed : colors.textDim} />
      <Text style={s.text}>{message}</Text>
      {isError && onRetry && (
        <TouchableOpacity style={s.btn} onPress={onRetry} accessibilityRole="button" testID="wag-retry">
          <Feather name="refresh-cw" size={13} color={colors.onPrimary} />
          <Text style={s.btnText}>Retry</Text>
        </TouchableOpacity>
      )}
      {!isError && onAction && actionLabel && (
        <TouchableOpacity style={s.btn} onPress={onAction} accessibilityRole="button">
          <Text style={s.btnText}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const stateStyles = (c: AppColors) => StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 28, paddingHorizontal: spacing.lg },
  text: { fontFamily: fonts.sans, fontSize: 13, color: c.textMuted, textAlign: 'center', maxWidth: 420 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.accentYellow, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.full },
  btnText: { fontFamily: fonts.ui, fontSize: 12, fontWeight: '700', color: c.onPrimary },
});

export function ChipRow<T>({ options, isActive, onPick, labelOf, keyOf, colors, label }: {
  options: T[];
  isActive: (o: T) => boolean;
  onPick: (o: T) => void;
  labelOf: (o: T) => string;
  keyOf: (o: T) => string;
  colors: AppColors;
  label: string;
}) {
  const s = chipStyles(colors);
  return (
    <View style={s.wrap}>
      <Text style={s.label}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row} style={s.scroller}>
        {options.map((o) => {
          const active = isActive(o);
          return (
            <TouchableOpacity
              key={keyOf(o)}
              style={[s.chip, active && s.chipActive]}
              onPress={() => onPick(o)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              testID={`wag-pick-${keyOf(o)}`}
            >
              <Text style={[s.chipText, active && s.chipTextActive]} numberOfLines={1}>{labelOf(o)}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

export const chipStyles = (c: AppColors) => StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
  scroller: { flexGrow: 0, flexShrink: 1 },
  label: { fontFamily: fonts.ui, fontSize: 12, fontWeight: '700', color: c.textDim },
  row: { gap: 6, alignItems: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: c.borderColor, backgroundColor: c.cardDark },
  chipActive: { borderColor: c.accentYellow, backgroundColor: c.accentYellowGlow },
  chipText: { fontFamily: fonts.ui, fontSize: 12, fontWeight: '600', color: c.textMuted },
  chipTextActive: { color: c.accentYellow, fontWeight: '700' },
});

export interface SummaryLine { key: string; icon: FeatherName; label: string; value: number | string; color: string }

export function summaryLines(data: WeekAtAGlance, c: AppColors): SummaryLine[] {
  if (data.role === 'teacher') {
    const t = data.summary as TeacherSummary;
    return [
      { key: 'sessions', icon: 'calendar', label: 'Teaching sessions', value: t.sessions, color: c.accentCyan },
      { key: 'assignments', icon: 'file-text', label: 'Assignments', value: t.assignments, color: c.accentYellow },
      { key: 'assessments', icon: 'check-square', label: 'Assessments', value: t.assessments, color: c.accentBlue },
      { key: 'submissions', icon: 'inbox', label: 'Submissions', value: t.submissions, color: c.accentGreen },
      { key: 'toReview', icon: 'edit-3', label: 'To review', value: t.toReview, color: c.accentYellow },
      { key: 'needSupport', icon: 'life-buoy', label: 'Need support', value: t.needSupport, color: c.accentRed },
    ];
  }
  const st = data.summary as StudentSummary;
  const lines: SummaryLine[] = [
    { key: 'completed', icon: 'check-circle', label: `of ${st.tasks} tasks completed`, value: st.completed, color: c.accentGreen },
    { key: 'dueToday', icon: 'clock', label: 'due today', value: st.dueToday, color: c.accentYellow },
    { key: 'upcoming', icon: 'arrow-right-circle', label: 'upcoming', value: st.upcoming, color: c.accentBlue },
    { key: 'overdue', icon: 'alert-circle', label: 'overdue', value: st.overdue, color: c.accentRed },
    { key: 'practice', icon: 'target', label: 'recommended practice', value: st.recommendedPractice, color: c.accentPurple },
  ];
  if (st.averageScore != null) {
    lines.push({ key: 'avg', icon: 'trending-up', label: 'average practice score', value: `${st.averageScore}%`, color: c.accentGreen });
  }
  return lines;
}
