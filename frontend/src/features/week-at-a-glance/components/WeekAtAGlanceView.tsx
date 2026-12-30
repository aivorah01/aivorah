/**
 * Week at a Glance — the full view inside the Schedule screen's first tab.
 * Same component for Student, Teacher (class selector) and Parent (child
 * selector); all data comes from GET /schedule/week-at-a-glance.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import ActivityIndicator from '../../../components/common/AivorahLoader';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius, spacing } from '../../../theme';
import type { AppColors } from '../../../theme';
import { WRAP_FLEX } from '../../../theme/wrapFlex';
import type { WeekItem } from '../api/weekAtAGlanceApi';
import { useWeekAtAGlance } from '../hooks/useWeekAtAGlance';
import { dayHeading, weekRangeLabel } from '../utils/weekDates';
import { routeForItem } from '../utils/itemMeta';
import DayStrip from './DayStrip';
import WeekItemRow from './WeekItemRow';
import { ChipRow, StateBox, chipStyles, summaryLines } from './parts';

type Role = 'student' | 'teacher' | 'parent';

interface Props {
  role: Role;
  navigation: any;
  /** Switch the Schedule screen to its Calendar tab (for schedule events). */
  onShowCalendar?: () => void;
  /** Parent: start on this child (e.g. the one picked on the dashboard). */
  initialChildId?: string;
  initialClassKey?: string;
}

export default function WeekAtAGlanceView({ role, navigation, onShowCalendar, initialChildId, initialClassKey }: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const isPhone = width < 600;
  const isWide = width >= 1000;
  const isTV = width >= 1600;
  const s = useMemo(() => makeStyles(colors, isPhone, isTV), [colors, isPhone, isTV]);
  const chip = useMemo(() => chipStyles(colors), [colors]);

  const w = useWeekAtAGlance({ childId: initialChildId, classKey: initialClassKey, asParent: role === 'parent' });
  const { data, loading, error } = w;
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');

  // A filter the new week does not have falls back to "All".
  const filters = data?.filters ?? [];
  const activeFilter = filters.some((f) => f.key === filter) ? filter : 'all';

  const shown = useMemo(() => {
    let items = data?.items ?? [];
    if (activeFilter === 'review') items = items.filter((i) => (i.progress?.toReview || 0) > 0);
    else if (activeFilter !== 'all') items = items.filter((i) => i.kind === activeFilter);
    return items;
  }, [data, activeFilter]);

  const dayGroups = useMemo(() => {
    const days = (data?.days ?? []).map((d) => d.date).filter((d) => !selectedDay || d === selectedDay);
    return days.map((date) => ({ date, items: shown.filter((i) => i.date === date) }))
      .filter((g) => g.items.length > 0 || g.date === selectedDay);
  }, [data, shown, selectedDay]);

  function openItem(item: WeekItem) {
    const route = routeForItem(item, role);
    if (route) {
      navigation.navigate(route);
    } else {
      onShowCalendar?.();
    }
  }

  const changeWeek = (fn: () => void) => { setSelectedDay(null); fn(); };

  // ── First load / hard error ───────────────────────────────────────────
  if (!data) {
    return (
      <View style={s.fill}>
        {error
          ? <StateBox kind="error" message={error} onRetry={w.reload} colors={colors} />
          : <StateBox kind="loading" colors={colors} />}
      </View>
    );
  }

  const noScope =
    (role === 'teacher' && (data.classes?.length ?? 0) === 0) ||
    (role === 'parent' && (data.children?.length ?? 0) === 0);

  const side = (
    <View style={[s.side, isWide && s.sideWide]}>
      <View style={s.card}>
        <Text style={s.cardTitle}>{role === 'teacher' ? 'This week in class' : 'This week'}</Text>
        <View style={s.tiles}>
          {summaryLines(data, colors).map((l) => (
            <View key={l.key} style={[s.tile, WRAP_FLEX]} accessibilityLabel={`${l.value} ${l.label}`}>
              <Feather name={l.icon} size={isTV ? 20 : 16} color={l.color} />
              <Text style={s.tileValue}>{l.value}</Text>
              <Text style={s.tileLabel} numberOfLines={2}>{l.label}</Text>
            </View>
          ))}
        </View>
      </View>
      {role === 'teacher' && (
        <View style={s.card} testID="wag-support">
          <Text style={s.cardTitle}>Students needing support</Text>
          {(data.support ?? []).length === 0 ? (
            <Text style={s.muted}>No one is behind this week.</Text>
          ) : (data.support ?? []).map((st) => (
            <TouchableOpacity
              key={st.studentId}
              style={s.supportRow}
              onPress={() => navigation.navigate('TeacherProgress', { studentId: st.studentId })}
              accessibilityRole="button"
            >
              <Feather name="user" size={14} color={colors.accentRed} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.supportName} numberOfLines={1}>{st.name}</Text>
                <Text style={s.muted} numberOfLines={2}>{st.reasons.join(' · ')}</Text>
              </View>
              <Feather name="chevron-right" size={14} color={colors.textDim} />
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <ScrollView style={s.fill} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} testID="wag-view">
      <View style={s.page}>
        {/* Class / child selector */}
        {role === 'teacher' && (data.classes?.length ?? 0) > 0 && (
          <ChipRow
            label="Class"
            options={data.classes!}
            isActive={(c) => c.key === w.classKey}
            onPick={(c) => { setSelectedDay(null); w.setClassKey(c.key); }}
            labelOf={(c) => c.label}
            keyOf={(c) => c.key}
            colors={colors}
          />
        )}
        {role === 'parent' && (data.children?.length ?? 0) > 0 && (
          <ChipRow
            label="Child"
            options={data.children!}
            isActive={(c) => c.id === w.childId}
            onPick={(c) => { setSelectedDay(null); w.setChildId(c.id); }}
            labelOf={(c) => [c.name, c.grade].filter(Boolean).join(' · ')}
            keyOf={(c) => c.id}
            colors={colors}
          />
        )}

        {/* Week navigation */}
        <View style={s.weekNav}>
          <TouchableOpacity style={s.navBtn} onPress={() => changeWeek(w.prevWeek)} accessibilityRole="button" accessibilityLabel="Previous week" testID="wag-prev">
            <Feather name="chevron-left" size={18} color={colors.textMain} />
          </TouchableOpacity>
          <Text style={s.weekLabel} numberOfLines={1}>{weekRangeLabel(data.week.start, data.week.end)}</Text>
          <TouchableOpacity style={s.navBtn} onPress={() => changeWeek(w.nextWeek)} accessibilityRole="button" accessibilityLabel="Next week" testID="wag-next">
            <Feather name="chevron-right" size={18} color={colors.textMain} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.todayBtn, w.isCurrentWeek && !selectedDay && s.todayBtnOff]}
            onPress={() => { changeWeek(w.goToday); }}
            accessibilityRole="button"
            testID="wag-today"
          >
            <Text style={s.todayText}>Today</Text>
          </TouchableOpacity>
          {loading && <ActivityIndicator size="small" color={colors.accentYellow} />}
        </View>

        {!!error && (
          <View style={s.inlineError} accessibilityRole="alert">
            <Feather name="alert-circle" size={14} color={colors.accentRed} />
            <Text style={[s.muted, { flex: 1 }]}>{error}</Text>
            <TouchableOpacity onPress={w.reload} accessibilityRole="button"><Text style={s.link}>Retry</Text></TouchableOpacity>
          </View>
        )}

        {noScope ? (
          role === 'teacher' ? (
            <StateBox kind="empty" colors={colors} message="You have no classes yet. A class appears here once students are linked to you or your school admin makes you a class teacher." />
          ) : (
            <StateBox kind="empty" colors={colors} message="Add your child to see their week." actionLabel="Add Child" onAction={() => navigation.navigate('ParentMyKids')} />
          )
        ) : (
          <>
            <DayStrip days={data.days} selected={selectedDay} onSelect={(d) => setSelectedDay((cur) => (cur === d ? null : d))} />

            {filters.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={chip.row} style={s.filters}>
                {filters.map((f) => (
                  <TouchableOpacity
                    key={f.key}
                    style={[chip.chip, activeFilter === f.key && chip.chipActive]}
                    onPress={() => setFilter(f.key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activeFilter === f.key }}
                    testID={`wag-filter-${f.key}`}
                  >
                    <Text style={[chip.chipText, activeFilter === f.key && chip.chipTextActive]}>{f.label} ({f.count})</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <View style={[s.main, isWide && s.mainWide]}>
              {!isWide && side}
              <View style={s.list}>
                {dayGroups.length === 0 ? (
                  <StateBox
                    kind="empty"
                    colors={colors}
                    message={activeFilter === 'all' ? 'Nothing scheduled for this week.' : 'Nothing in this filter this week.'}
                  />
                ) : dayGroups.map((g) => (
                  <View key={g.date} style={s.group}>
                    <Text style={[s.dayTitle, g.date === data.week.today && s.dayTitleToday]}>{dayHeading(g.date, data.week.today)}</Text>
                    {g.items.length === 0
                      ? <Text style={s.muted}>Nothing on this day.</Text>
                      : g.items.map((it) => <WeekItemRow key={it.id} item={it} role={role} onPress={openItem} large={isTV} />)}
                  </View>
                ))}
              </View>
              {isWide && side}
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const makeStyles = (c: AppColors, isPhone: boolean, isTV: boolean) => StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: isPhone ? spacing.lg : spacing.xl, paddingBottom: 48 },
  page: { width: '100%', maxWidth: isTV ? 1800 : 1400, alignSelf: 'center', gap: spacing.lg },
  weekNav: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: c.cardDark, borderWidth: 1, borderColor: c.borderColor,
    borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  navBtn: { padding: 6, borderRadius: radius.sm },
  weekLabel: { flex: 1, minWidth: 0, textAlign: 'center', fontFamily: fonts.title, fontSize: isTV ? 20 : isPhone ? 13 : 15, fontWeight: '700', color: c.textMain },
  todayBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: c.accentYellow },
  todayBtnOff: { opacity: 0.5 },
  todayText: { fontFamily: fonts.ui, fontSize: 12, fontWeight: '700', color: c.accentYellow },
  inlineError: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: spacing.md, borderRadius: radius.sm, borderWidth: 1, borderColor: c.accentRed + '55' },
  link: { fontFamily: fonts.ui, fontSize: 12, fontWeight: '700', color: c.accentYellow },
  filters: { flexGrow: 0 },
  main: { gap: spacing.lg },
  mainWide: { flexDirection: 'row', alignItems: 'flex-start' },
  list: { flex: isPhone ? undefined : 2, minWidth: 0, gap: spacing.lg },
  group: { gap: spacing.sm },
  dayTitle: { fontFamily: fonts.title, fontSize: isTV ? 18 : 14, fontWeight: '700', color: c.textMain },
  dayTitleToday: { color: c.accentYellow },
  side: { gap: spacing.lg },
  sideWide: { flex: 1, minWidth: 280, maxWidth: 420 },
  card: { backgroundColor: c.cardDark, borderWidth: 1, borderColor: c.borderColor, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  cardTitle: { fontFamily: fonts.title, fontSize: isTV ? 20 : 15, fontWeight: '700', color: c.textMain },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { minWidth: isPhone ? 130 : 140, padding: spacing.md, borderRadius: radius.sm, backgroundColor: c.surfaceSubtle, gap: 4 },
  tileValue: { fontFamily: fonts.card, fontSize: isTV ? 26 : 20, fontWeight: '700', color: c.textMain },
  tileLabel: { fontFamily: fonts.sans, fontSize: isTV ? 14 : 12, color: c.textMuted },
  muted: { fontFamily: fonts.sans, fontSize: isTV ? 15 : 12, color: c.textMuted },
  supportRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6 },
  supportName: { fontFamily: fonts.ui, fontSize: isTV ? 16 : 13, fontWeight: '700', color: c.textMain },
});
