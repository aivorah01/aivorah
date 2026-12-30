/**
 * Week at a Glance — compact preview card for the Student, Teacher and Parent
 * dashboards. "View Full Week" opens the Week at a Glance tab in Schedule.
 */
import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius, spacing } from '../../../theme';
import type { AppColors } from '../../../theme';
import { WRAP_FLEX } from '../../../theme/wrapFlex';
import type { TeacherSummary, WeekItem } from '../api/weekAtAGlanceApi';
import { useWeekAtAGlance } from '../hooks/useWeekAtAGlance';
import { dayHeading, weekRangeLabel } from '../utils/weekDates';
import { SCHEDULE_ROUTE, routeForItem } from '../utils/itemMeta';
import DayStrip from './DayStrip';
import WeekItemRow from './WeekItemRow';
import { StateBox, summaryLines } from './parts';

type Role = 'student' | 'teacher' | 'parent';

interface Props {
  role: Role;
  navigation: any;
  /** Parent: the child selected on the dashboard. */
  childId?: string;
  classKey?: string;
}

const TODAY_LIMIT = 3;

export default function WeekAtAGlanceCard({ role, navigation, childId, classKey }: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const isPhone = width < 600;
  const s = useMemo(() => makeStyles(colors, isPhone), [colors, isPhone]);
  const { data: response, loading, error, reload } = useWeekAtAGlance({ childId, classKey, asParent: role === 'parent' });
  const data = !classKey || response?.class?.key === classKey ? response : null;

  const openFullWeek = () => navigation.navigate(SCHEDULE_ROUTE[role], {
    tab: 'week',
    childId: role === 'parent' ? childId : undefined,
    classKey,
    openedAt: Date.now(),
  });

  function openItem(item: WeekItem) {
    const route = routeForItem(item, role);
    if (route) navigation.navigate(route);
    else navigation.navigate(SCHEDULE_ROUTE[role], { tab: 'calendar', openedAt: Date.now() });
  }

  const today = data?.week.today;
  const todayItems = (data?.items ?? []).filter((i) => i.date === today);
  const subtitle = data
    ? [
        weekRangeLabel(data.week.start, data.week.end),
        role === 'teacher' ? data.class?.label : role === 'parent' ? data.student?.name : null,
      ].filter(Boolean).join(' · ')
    : 'This week';

  let body: React.ReactNode;
  if (!data) {
    body = response && !loading && !error
      ? <StateBox kind="empty" message="No teaching week is available for this class." colors={colors} />
      : error
      ? <StateBox kind="error" message={error} onRetry={reload} colors={colors} />
      : <StateBox kind="loading" message="Loading this week…" colors={colors} />;
  } else if (role === 'teacher' && (data.classes?.length ?? 0) === 0) {
    body = <StateBox kind="empty" colors={colors} message="No classes yet — your week appears here once students are linked to you." />;
  } else if (role === 'teacher') {
    const t = data.summary as TeacherSummary;
    const tiles = [
      { key: 'a', label: 'Assignments', value: t.assignments, icon: 'file-text' as const, color: colors.accentYellow },
      { key: 'b', label: 'Assessments', value: t.assessments, icon: 'check-square' as const, color: colors.accentBlue },
      { key: 'c', label: 'Submissions to review', value: t.toReview, icon: 'edit-3' as const, color: colors.accentGreen },
      { key: 'd', label: 'Students need support', value: t.needSupport, icon: 'life-buoy' as const, color: colors.accentRed },
    ];
    body = (
      <>
        <DayStrip days={data.days} compact />
        <View style={s.tiles}>
          {tiles.map((tile) => (
            <View key={tile.key} style={[s.tile, WRAP_FLEX, { backgroundColor: tile.color + '19' }]} accessibilityLabel={`${tile.value} ${tile.label}`}>
              <Feather name={tile.icon} size={20} color={tile.color} />
              <View style={{ flex: 1 }}>
                <Text style={s.tileValue}>{tile.value}</Text>
                <Text style={s.tileLabel}>{tile.label}</Text>
              </View>
            </View>
          ))}
        </View>
        {todayItems.length > 0 && (
          <View style={s.col}>
            <Text style={s.colTitle}>{dayHeading(today!, today!)}</Text>
            {todayItems.slice(0, TODAY_LIMIT).map((it) => <WeekItemRow key={it.id} item={it} role={role} onPress={openItem} dense />)}
          </View>
        )}
      </>
    );
  } else {
    const lines = summaryLines(data, colors).slice(0, 5);
    body = (
      <>
        <DayStrip days={data.days} compact />
        <View style={s.cols}>
          <View style={[s.col, WRAP_FLEX]}>
            <Text style={s.colTitle}>{dayHeading(today!, today!)}</Text>
            {todayItems.length === 0
              ? <Text style={s.muted}>Nothing due today.</Text>
              : todayItems.slice(0, TODAY_LIMIT).map((it) => <WeekItemRow key={it.id} item={it} role={role} onPress={openItem} dense />)}
            {todayItems.length > TODAY_LIMIT && <Text style={s.muted}>+{todayItems.length - TODAY_LIMIT} more today</Text>}
          </View>
          <View style={[s.col, WRAP_FLEX]}>
            <Text style={s.colTitle}>This week summary</Text>
            {lines.map((l) => (
              <View key={l.key} style={s.line}>
                <Feather name={l.icon} size={14} color={l.color} />
                <Text style={s.lineText} numberOfLines={1}><Text style={s.lineValue}>{l.value}</Text> {l.label}</Text>
              </View>
            ))}
          </View>
        </View>
      </>
    );
  }

  return (
    <View style={[s.card, role === 'teacher' && s.teacherCard]} testID="wag-card">
      <View style={s.head}>
        <View style={s.headIcon}><Feather name="calendar" size={16} color={colors.accentYellow} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.title} numberOfLines={1}>{role === 'teacher' ? 'My Teaching Week' : 'Week at a Glance'}</Text>
          <Text style={s.subtitle} numberOfLines={1}>{subtitle}</Text>
        </View>
        <TouchableOpacity style={s.viewAll} onPress={openFullWeek} accessibilityRole="button" testID="wag-view-full-week">
          <Text style={s.viewAllText}>{isPhone ? 'Full week' : 'View Full Week'}</Text>
          <Feather name="arrow-right" size={13} color={colors.accentYellow} />
        </TouchableOpacity>
      </View>
      {loading && data ? <View style={s.refreshing} /> : null}
      {body}
    </View>
  );
}

const makeStyles = (c: AppColors, isPhone: boolean) => StyleSheet.create({
  card: {
    backgroundColor: c.cardDark, borderWidth: 1.5, borderColor: c.accentYellow + '66',
    borderRadius: radius.lg, padding: isPhone ? spacing.md : spacing.lg, gap: spacing.md, marginBottom: spacing.lg,
  },
  teacherCard: { marginBottom: 0, borderWidth: 1, borderColor: c.borderColor, borderRadius: 17, padding: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headIcon: { width: 32, height: 32, borderRadius: radius.sm, backgroundColor: c.accentYellowGlow, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.title, fontSize: isPhone ? 15 : 17, fontWeight: '700', color: c.textMain },
  subtitle: { fontFamily: fonts.sans, fontSize: 12, color: c.textMuted },
  viewAll: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 4 },
  viewAllText: { fontFamily: fonts.ui, fontSize: 12, fontWeight: '700', color: c.accentYellow },
  refreshing: { height: 2, backgroundColor: c.accentYellow + '55', borderRadius: 1 },
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  col: { minWidth: isPhone ? 240 : 260, gap: spacing.sm },
  colTitle: { fontFamily: fonts.ui, fontSize: 13, fontWeight: '700', color: c.textMain },
  muted: { fontFamily: fonts.sans, fontSize: 12, color: c.textMuted },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lineText: { flex: 1, minWidth: 0, fontFamily: fonts.sans, fontSize: 13, color: c.textMuted },
  lineValue: { fontFamily: fonts.ui, fontWeight: '700', color: c.textMain },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { minWidth: isPhone ? 128 : 150, padding: 10, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 9 },
  tileValue: { fontFamily: fonts.card, fontSize: 20, fontWeight: '700', color: c.textMain },
  tileLabel: { fontFamily: fonts.sans, fontSize: 12, color: c.textMuted },
});
