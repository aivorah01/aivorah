import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import type { AppColors } from '../../../theme';
import type { WeekDay } from '../api/weekAtAGlanceApi';
import { dayNumber, dayShort } from '../utils/weekDates';

interface Props {
  days: WeekDay[];
  selected?: string | null;
  onSelect?: (date: string) => void;
  compact?: boolean;
}

// One marker per day: overdue (red) > still due (accent) > all done (green) > events only (blue).
function dotColor(d: WeekDay, c: AppColors): string | null {
  if (d.overdue) return c.accentRed;
  if (d.due) return c.accentYellow;
  if (d.completed > 0) return c.accentGreen;
  if (d.events || d.total) return c.accentBlue;
  return null;
}

export default function DayStrip({ days, selected, onSelect, compact }: Props) {
  const { colors } = useTheme();
  const s = useMemo(() => makeStyles(colors, !!compact), [colors, compact]);
  return (
    <View style={s.row} accessibilityRole={onSelect ? 'tablist' : undefined}>
      {days.map((d) => {
        const isSel = selected === d.date;
        const dot = dotColor(d, colors);
        const label = `${dayShort(d.date)} ${dayNumber(d.date)}${d.isToday ? ', today' : ''}: ${d.total} item${d.total === 1 ? '' : 's'}${d.overdue ? `, ${d.overdue} overdue` : ''}`;
        const body = (
          <>
            <Text style={[s.dow, d.isToday && s.todayText]} numberOfLines={1}>{dayShort(d.date)}</Text>
            <Text style={[s.num, d.isToday && s.todayText]}>{dayNumber(d.date)}</Text>
            <View style={[s.dot, { backgroundColor: dot || 'transparent' }]} />
          </>
        );
        const style = [s.day, d.isToday && s.today, isSel && s.selected];
        return onSelect ? (
          <TouchableOpacity
            key={d.date}
            style={style}
            onPress={() => onSelect(d.date)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSel }}
            accessibilityLabel={label}
            testID={`wag-day-${d.date}`}
          >
            {body}
          </TouchableOpacity>
        ) : (
          <View key={d.date} style={style} accessibilityLabel={label}>{body}</View>
        );
      })}
    </View>
  );
}

const makeStyles = (c: AppColors, compact: boolean) => StyleSheet.create({
  row: { flexDirection: 'row', gap: compact ? 4 : 6 },
  day: {
    flex: 1, minWidth: 0, alignItems: 'center', gap: compact ? 2 : 4,
    paddingVertical: compact ? 6 : 10, borderRadius: radius.sm,
    borderWidth: 1, borderColor: c.borderColor, backgroundColor: c.cardDark,
  },
  today: { borderColor: c.accentYellow, backgroundColor: c.accentYellowGlow },
  selected: { borderColor: c.accentYellow, borderWidth: 2 },
  dow: { fontFamily: fonts.ui, fontSize: compact ? 10 : 12, fontWeight: '600', color: c.textDim },
  num: { fontFamily: fonts.ui, fontSize: compact ? 13 : 16, fontWeight: '700', color: c.textMain },
  todayText: { color: c.accentYellow },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
