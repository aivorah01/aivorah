import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius, spacing } from '../../../theme';
import type { AppColors } from '../../../theme';

export type ScheduleTab = 'week' | 'calendar' | 'timetable';

const TABS: { key: ScheduleTab; label: string; icon: 'grid' | 'calendar' | 'clock' }[] = [
  { key: 'week', label: 'Week at a Glance', icon: 'grid' },
  { key: 'calendar', label: 'Calendar', icon: 'calendar' },
  { key: 'timetable', label: 'Timetable', icon: 'clock' },
];

const isTab = (v: unknown): v is ScheduleTab => v === 'week' || v === 'calendar' || v === 'timetable';

/**
 * Tab state for the Schedule screens. Opening Schedule from the sidebar keeps
 * today's behaviour (Calendar); "View Full Week" passes { tab: 'week' }, a
 * notification deep link (highlightId) always lands on Calendar.
 * Drawer screens stay mounted, so a later navigate(..., { tab, openedAt }) must
 * switch the tab too — openedAt makes every such navigation a new request.
 */
export function useScheduleTab(route: any, teacherCalendar = false): [ScheduleTab, (t: ScheduleTab) => void] {
  const p = route?.params || {};
  const requested: ScheduleTab | null = p.highlightId ? 'calendar' : teacherCalendar && p.tab === 'timetable' ? 'calendar' : isTab(p.tab) ? p.tab : null;
  const [tab, setTab] = useState<ScheduleTab>(requested ?? (teacherCalendar ? 'week' : 'calendar'));
  // A new navigation request switches the tab (state adjusted during render,
  // as React recommends for "reset when a prop changes" — no effect needed).
  const requestKey = `${requested}|${p.openedAt ?? ''}|${p.highlightId ?? ''}`;
  const [seenKey, setSeenKey] = useState(requestKey);
  if (requestKey !== seenKey) {
    setSeenKey(requestKey);
    if (requested) setTab(requested);
  }
  return [tab, setTab];
}

type TabsProps = { value: ScheduleTab; onChange: (t: ScheduleTab) => void; hideTimetable?: boolean };

export default function ScheduleTabs({ value, onChange, hideTimetable }: TabsProps) {
  const { colors } = useTheme();
  const isPhone = useWindowDimensions().width < 600;
  const s = useMemo(() => makeStyles(colors, isPhone), [colors, isPhone]);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.scroller} contentContainerStyle={s.row} accessibilityRole="tablist">
      {TABS.filter(t => !hideTimetable || t.key !== 'timetable').map((t) => {
        const active = value === t.key;
        return (
          <TouchableOpacity
            key={t.key}
            style={[s.tab, active && s.tabActive]}
            onPress={() => onChange(t.key)}
            accessibilityRole="tab"
            accessibilityLabel={t.label}
            accessibilityState={{ selected: active }}
            testID={`schedule-tab-${t.key}`}
          >
            {!isPhone && <Feather name={t.icon} size={13} color={active ? colors.onPrimary : colors.textMuted} />}
            <Text style={[s.text, active && s.textActive]} numberOfLines={1}>{t.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

// Kept as a plain View wrapper so screens can place it under their header.
export function ScheduleTabsBar(props: TabsProps) {
  const { colors } = useTheme();
  const isPhone = useWindowDimensions().width < 600;
  return (
    <View style={{ paddingHorizontal: isPhone ? spacing.lg : spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.xs, backgroundColor: colors.bgDark }}>
      <ScheduleTabs {...props} />
    </View>
  );
}

const makeStyles = (c: AppColors, isPhone: boolean) => StyleSheet.create({
  scroller: { flexGrow: 0 },
  row: { gap: isPhone ? 6 : spacing.sm, alignItems: 'center' },
  tab: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: isPhone ? 11 : 14, paddingVertical: 8, borderRadius: radius.full,
    borderWidth: 1, borderColor: c.borderColor, backgroundColor: c.cardDark,
  },
  tabActive: { backgroundColor: c.accentYellow, borderColor: c.accentYellow },
  text: { fontFamily: fonts.ui, fontSize: isPhone ? 12 : 13, fontWeight: '600', color: c.textMuted },
  textActive: { color: c.onPrimary, fontWeight: '700' },
});
