/**
 * Weekly timetable grid: days as columns, periods (with times) as rows, breaks
 * and lunch as full-width strips. Columns share the available width and the
 * grid only scrolls sideways when the days truly do not fit (phones use
 * DayAgenda instead). Cells show subject, teacher or class, room and the
 * session type; cells with problems get a red (error) or amber (warning) edge.
 * With onCellPress every lesson cell (and empty cell) is a button.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, type LayoutChangeEvent } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { radius, fonts } from '../../../theme';
import type { Entry, Issue, PeriodDef } from '../types';
import { DAY_SHORT, DAY_LONG, cellMap, isBreakPeriod, sessionTint, SESSION_ICON, SESSION_LABEL, todayCode, PERIOD_TYPE_LABEL } from '../utils';
import { useTones, useTTLayout } from '../ui/TimetableUi';

const TIME_COL = 96;
const MIN_COL = 128;

export interface WeekGridProps {
  periods: PeriodDef[];
  days: string[];
  entries: Entry[];
  /** class: show the teacher under the subject; teacher: show the class. */
  perspective: 'class' | 'teacher';
  teacherName?: (id: string | null) => string | null;
  issues?: Map<string, Issue[]>;
  highlightToday?: boolean;
  focusEntryId?: string | null;
  onCellPress?: (day: string, period: PeriodDef, entries: Entry[]) => void;
  testID?: string;
}

export default function WeekGrid({ periods, days, entries, perspective, teacherName, issues, highlightToday = true, focusEntryId, onCellPress, testID }: WeekGridProps) {
  const { colors } = useTheme();
  const { isTV } = useTTLayout();
  const [w, setW] = useState(0);
  const cells = useMemo(() => cellMap(entries), [entries]);
  const today = todayCode();
  const timeCol = isTV ? 120 : TIME_COL;
  const fitCol = w ? Math.floor((w - timeCol) / Math.max(days.length, 1)) : MIN_COL;
  const col = Math.max(MIN_COL, fitCol);
  const needsScroll = w > 0 && fitCol < MIN_COL;
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  const header = (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: timeCol, padding: 10, justifyContent: 'flex-end' }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 13, fontWeight: '800', color: colors.textDim }}>PERIOD</Text>
      </View>
      {days.map((d) => {
        const isToday = highlightToday && d === today;
        return (
          <View key={d} style={{ width: col, paddingVertical: 10, alignItems: 'center', borderTopLeftRadius: 10, borderTopRightRadius: 10, backgroundColor: isToday ? colors.navActiveBg : 'transparent' }}>
            <Text style={{ fontFamily: fonts.sans, fontSize: isTV ? 18 : 15, fontWeight: '800', color: isToday ? colors.navActiveText : colors.textHeading }}>{DAY_SHORT[d] || d}</Text>
            {isToday && <Text style={{ fontFamily: fonts.sans, fontSize: 12, fontWeight: '700', color: colors.navActiveText }}>Today</Text>}
          </View>
        );
      })}
    </View>
  );

  const body = periods.map((p) => {
    if (isBreakPeriod(p)) {
      return (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'stretch', marginTop: 6 }}>
          <PeriodLabel p={p} width={timeCol} />
          <View style={{ width: col * days.length, minHeight: 40, borderRadius: radius.sm, backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.borderColor, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Feather name={p.type === 'lunch' ? 'coffee' : 'pause-circle'} size={16} color={colors.textMuted} />
            <Text style={{ fontFamily: fonts.sans, fontSize: 14.5, fontWeight: '700', color: colors.textMuted }}>{p.name || PERIOD_TYPE_LABEL[p.type]}</Text>
          </View>
        </View>
      );
    }
    return (
      <View key={p.id} style={{ flexDirection: 'row', alignItems: 'stretch', marginTop: 6 }}>
        <PeriodLabel p={p} width={timeCol} />
        {days.map((d) => (
          <View key={d} style={{ width: col, paddingHorizontal: 3, backgroundColor: highlightToday && d === today ? colors.navActiveBg + '66' : 'transparent' }}>
            <Cell
              day={d} period={p} list={cells.get(`${d}|${p.id}`) || []} perspective={perspective} teacherName={teacherName}
              issues={issues} focusEntryId={focusEntryId} onPress={onCellPress}
            />
          </View>
        ))}
      </View>
    );
  });

  return (
    <View onLayout={onLayout} testID={testID} accessibilityLabel="Weekly timetable">
      {needsScroll ? (
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View>{header}{body}</View>
        </ScrollView>
      ) : (
        <View>{header}{body}</View>
      )}
    </View>
  );
}

function PeriodLabel({ p, width }: { p: PeriodDef; width: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width, paddingRight: 8, justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '800', color: colors.textHeading }}>{p.code}</Text>
      {!!p.name && !isBreakPeriod(p) && <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 12.5, color: colors.textMuted }}>{p.name}</Text>}
      {!!p.start && <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textMuted }}>{p.start}–{p.end}</Text>}
    </View>
  );
}

function Cell({ day, period, list, perspective, teacherName, issues, focusEntryId, onPress }: {
  day: string; period: PeriodDef; list: Entry[]; perspective: 'class' | 'teacher'; teacherName?: (id: string | null) => string | null;
  issues?: Map<string, Issue[]>; focusEntryId?: string | null; onPress?: WeekGridProps['onCellPress'];
}) {
  const { colors, isDark } = useTheme();
  const tones = useTones();
  const cellIssues = list.flatMap((e) => issues?.get(e.id) || []);
  const hasError = cellIssues.some((i) => i.severity === 'error');
  const hasWarn = !hasError && cellIssues.length > 0;
  const focused = !!focusEntryId && list.some((e) => e.id === focusEntryId);
  const label = list.length
    ? list.map((e) => `${e.subject || SESSION_LABEL[e.type]}${e.room ? `, ${e.room}` : ''}`).join('; ')
    : 'Empty';

  const inner = list.length === 0 ? (
    <View style={{ flex: 1, minHeight: 74, borderRadius: radius.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderColor, alignItems: 'center', justifyContent: 'center' }}>
      {onPress
        ? <Feather name="plus" size={18} color={colors.textDim} />
        : <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textDim }}>{period.type === 'free' ? 'Free' : '—'}</Text>}
    </View>
  ) : (
    <View style={{ gap: 4 }}>
      {list.map((e) => {
        const t = sessionTint(e.type, e.subject, isDark);
        const second = perspective === 'teacher'
          ? e.classLabel || [e.grade, e.section].filter(Boolean).join(' ')
          : (e.teacherName || teacherName?.(e.teacherId) || '');
        const own = issues?.get(e.id) || [];
        const err = own.some((i) => i.severity === 'error');
        const warn = !err && own.length > 0;
        return (
          <View key={e.id} style={{
            minHeight: list.length > 1 ? 52 : 74, padding: 8, borderRadius: radius.sm, backgroundColor: t.bg,
            borderWidth: err || warn || focused ? 2 : 1, borderColor: err ? tones.error.fg : warn ? tones.warning.fg : focused ? colors.primary : t.border,
          }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              {e.type !== 'class' && <Feather name={SESSION_ICON[e.type] as any} size={13} color={t.fg} />}
              <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.sans, fontSize: 14.5, fontWeight: '800', color: t.fg }}>{e.subject || SESSION_LABEL[e.type]}</Text>
              {(err || warn) && <Feather name={err ? 'alert-octagon' : 'alert-triangle'} size={14} color={err ? tones.error.fg : tones.warning.fg} />}
            </View>
            {!!second && <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textMain }}>{second}</Text>}
            {!!e.room && <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 12.5, color: colors.textMuted }}>{e.room}</Text>}
          </View>
        );
      })}
    </View>
  );

  if (!onPress) {
    return <View accessible accessibilityLabel={`${DAY_LONG[day]} ${period.code}: ${label}`} style={{ flex: 1 }}>{inner}</View>;
  }
  return (
    <Pressable
      onPress={() => onPress(day, period, list)}
      accessibilityRole="button"
      accessibilityLabel={`${DAY_LONG[day]} ${period.code} ${period.start}: ${label}${hasError ? ', has an error' : hasWarn ? ', has a warning' : ''}. Edit`}
      testID={`tt-cell-${day}-${period.code}`}
      style={(s: any) => [{ flex: 1, borderRadius: radius.sm }, s.hovered && { opacity: 0.85 }]}
    >
      {inner}
    </Pressable>
  );
}

/** Phones: one day at a time, as a list of periods. */
export function DayAgenda({ periods, days, entries, perspective, teacherName, issues, onCellPress, initialDay, testID }: WeekGridProps & { initialDay?: string }) {
  const { colors, isDark } = useTheme();
  const tones = useTones();
  const today = todayCode();
  const [day, setDay] = useState(initialDay && days.includes(initialDay) ? initialDay : days.includes(today) ? today : days[0]);
  const cells = useMemo(() => cellMap(entries), [entries]);
  return (
    <View testID={testID} style={{ gap: 10 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} accessibilityRole="tablist">
        {days.map((d) => {
          const on = d === day;
          return (
            <Pressable key={d} onPress={() => setDay(d)} accessibilityRole="tab" accessibilityState={{ selected: on }} testID={`tt-day-${d}`}
              style={{ minHeight: 44, minWidth: 56, paddingHorizontal: 12, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.primary : colors.borderColor, backgroundColor: on ? colors.primary : colors.cardDark }}>
              <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 14.5, color: on ? colors.onPrimary : colors.textHeading }}>{DAY_SHORT[d]}</Text>
              {d === today && <Text style={{ fontSize: 11, fontWeight: '700', color: on ? colors.onPrimary : colors.primary }}>Today</Text>}
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={{ fontFamily: fonts.serif, fontSize: 18, fontWeight: '800', color: colors.textHeading }}>{DAY_LONG[day]}{day === today ? ' · Today' : ''}</Text>
      {periods.map((p) => {
        const list = cells.get(`${day}|${p.id}`) || [];
        const time = p.start ? `${p.start}–${p.end}` : '';
        if (isBreakPeriod(p)) {
          return (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceSubtle }}>
              <Feather name={p.type === 'lunch' ? 'coffee' : 'pause-circle'} size={16} color={colors.textMuted} />
              <Text style={{ flex: 1, fontFamily: fonts.sans, fontWeight: '700', color: colors.textMuted }}>{p.name || PERIOD_TYPE_LABEL[p.type]}</Text>
              <Text style={{ fontFamily: fonts.sans, color: colors.textMuted }}>{time}</Text>
            </View>
          );
        }
        const content = (
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'stretch' }}>
            <View style={{ width: 70, paddingTop: 4 }}>
              <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 15, color: colors.textHeading }}>{p.code}</Text>
              <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textMuted }}>{time}</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              {list.length === 0 ? (
                <View style={{ minHeight: 52, borderRadius: radius.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderColor, justifyContent: 'center', paddingHorizontal: 12 }}>
                  <Text style={{ fontFamily: fonts.sans, color: colors.textDim }}>{onCellPress ? 'Empty · tap to add' : 'Free'}</Text>
                </View>
              ) : list.map((e) => {
                const t = sessionTint(e.type, e.subject, isDark);
                const own = issues?.get(e.id) || [];
                const err = own.some((i) => i.severity === 'error');
                const second = perspective === 'teacher' ? (e.classLabel || [e.grade, e.section].filter(Boolean).join(' ')) : (e.teacherName || teacherName?.(e.teacherId) || '');
                return (
                  <View key={e.id} style={{ padding: 10, borderRadius: radius.sm, backgroundColor: t.bg, borderWidth: own.length ? 2 : 1, borderColor: err ? tones.error.fg : own.length ? tones.warning.fg : t.border }}>
                    <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 15.5, color: t.fg }}>{e.subject || SESSION_LABEL[e.type]}{e.type !== 'class' && e.subject ? ` · ${SESSION_LABEL[e.type]}` : ''}</Text>
                    {[second, e.room].filter(Boolean).length > 0 && (
                      <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: colors.textMain }}>{[second, e.room].filter(Boolean).join(' · ')}</Text>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        );
        return onCellPress ? (
          <Pressable key={p.id} onPress={() => onCellPress(day, p, list)} accessibilityRole="button" accessibilityLabel={`${DAY_LONG[day]} ${p.code}. Edit`} testID={`tt-cell-${day}-${p.code}`}>{content}</Pressable>
        ) : <View key={p.id}>{content}</View>;
      })}
    </View>
  );
}
