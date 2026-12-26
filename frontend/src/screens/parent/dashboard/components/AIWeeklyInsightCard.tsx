import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import type { ChildData } from '../types';
import CircleProgress from './common/CircleProgress';
import { formatStudyTime } from '../utils/dashboardHelpers';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

// Only what was recorded: every line is a number from this week or from the child's record.
export default function AIWeeklyInsightCard({
  child, weeklyProgressPct, week, insightTopic, isWide, onViewReport, colors, s,
}: {
  child: ChildData; weeklyProgressPct: number; insightTopic: string;
  week: { minutes: number; activeDays: number; topics: number } | null;
  isWide: boolean; onViewReport: () => void; colors: AppColors; s: any;
}) {
  if (!child.id) return null;
  const studied = !!week && week.minutes > 0;
  const facts = week ? [
    { done: studied, text: studied ? `Studied on ${count(week.activeDays, 'day')} this week` : 'No study time this week yet' },
    { done: week.topics > 0, text: week.topics > 0 ? `${count(week.topics, 'topic')} finished this week` : 'No topic finished this week yet' },
    { done: child.assignmentsDone > 0, text: child.assignmentsDone > 0 ? `${count(child.assignmentsDone, 'assignment')} done so far` : 'No assignment done yet' },
  ] : [];

  return (
    <View style={[s.insightCard, isWide && { flex: 1 }]}>
      <View style={s.insightHeader}>
        <View style={s.insightPill}>
          <Feather name="zap" size={11} color={colors.accentYellow} />
          <Text style={s.insightPillText}>Weekly Insight</Text>
        </View>
      </View>

      <View style={s.insightBody}>
        <View style={{ flex: 1 }}>
          <Text style={s.insightHeadline}>
            {!week ? (
              <Text style={{ color: colors.textMain }}>{child.name}&apos;s week so far</Text>
            ) : studied ? (
              <>
                <Text style={{ color: colors.textMain }}>{child.name} studied </Text>
                <Text style={{ color: colors.accentYellow, fontWeight: '700' }}>{formatStudyTime(week.minutes)}</Text>
                <Text style={{ color: colors.textMain }}> this week.</Text>
              </>
            ) : (
              <Text style={{ color: colors.textMain }}>{child.name} has not studied this week yet.</Text>
            )}
          </Text>

          <View style={s.insightBullets}>
            {facts.map((fact) => (
              <View key={fact.text} style={s.insightBulletRow}>
                <Feather name={fact.done ? 'check-circle' : 'circle'} size={13} color={fact.done ? colors.accentYellow : colors.textDim} />
                <Text style={s.insightBulletText}>{fact.text}</Text>
              </View>
            ))}
          </View>

          <View style={s.insightRec}>
            <Text style={s.insightRecLabel}>Today&apos;s Recommendation</Text>
            <View style={s.insightRecRow}>
              <Feather name="book-open" size={14} color={colors.textMuted} />
              <Text style={s.insightRecText}>
                {insightTopic ? <>Spend 15 minutes on{'\n'}
                <Text style={{ color: colors.textMain, fontWeight: '600' }}>&quot;{insightTopic}&quot;</Text></> : 'Choose a first topic together in Learning Paths'}
              </Text>
            </View>
          </View>
        </View>

        <CircleProgress pct={weeklyProgressPct} colors={colors} />
      </View>

      <TouchableOpacity testID="ai-insight-view-report" style={s.insightCta} onPress={onViewReport} activeOpacity={0.85}>
        <Text style={s.insightCtaText}>View Detailed Report</Text>
        <Feather name="arrow-right" size={13} color={colors.accentYellow} />
      </TouchableOpacity>
    </View>
  );
}
