import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius, spacing } from '../../../theme';
import type { AppColors } from '../../../theme';
import type { WeekItem } from '../api/weekAtAGlanceApi';
import { KIND_META, itemMetaLine, kindColor, statusColor, statusLabel } from '../utils/itemMeta';

interface Props {
  item: WeekItem;
  role: string;
  onPress?: (item: WeekItem) => void;
  dense?: boolean;
  large?: boolean;
}

export default function WeekItemRow({ item, role, onPress, dense, large }: Props) {
  const { colors } = useTheme();
  const s = useMemo(() => makeStyles(colors, !!dense, !!large), [colors, dense, large]);
  const meta = KIND_META[item.kind];
  const kc = kindColor(item.kind, colors);
  const sc = statusColor(item.status, colors);
  const line = itemMetaLine(item, role);
  const status = statusLabel(item, role);
  return (
    <TouchableOpacity
      style={s.row}
      onPress={onPress ? () => onPress(item) : undefined}
      disabled={!onPress}
      activeOpacity={0.75}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${meta.label}: ${item.title}. ${status}${line ? `. ${line}` : ''}`}
      testID={`wag-item-${item.id}`}
    >
      <View style={[s.icon, { backgroundColor: kc + '1F' }]}>
        <Feather name={meta.icon} size={dense ? 14 : large ? 20 : 16} color={kc} />
      </View>
      <View style={s.text}>
        <Text style={[s.title, item.status === 'completed' && s.done]} numberOfLines={2}>{item.title}</Text>
        {!!line && <Text style={s.sub} numberOfLines={dense ? 1 : 2}>{line}</Text>}
      </View>
      <View style={[s.badge, { backgroundColor: sc + '1F', borderColor: sc + '55' }]}>
        <Text style={[s.badgeText, { color: sc }]} numberOfLines={1}>{status}</Text>
      </View>
      {!!onPress && <Feather name="chevron-right" size={16} color={colors.textDim} />}
    </TouchableOpacity>
  );
}

const makeStyles = (c: AppColors, dense: boolean, large: boolean) => StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: dense ? 8 : large ? 16 : 12, paddingHorizontal: dense ? 10 : spacing.lg,
    borderRadius: radius.sm, borderWidth: 1, borderColor: c.borderColor, backgroundColor: c.cardDark,
  },
  icon: { width: dense ? 28 : large ? 42 : 34, height: dense ? 28 : large ? 42 : 34, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: fonts.ui, fontSize: dense ? 13 : large ? 18 : 14, fontWeight: '700', color: c.textMain },
  done: { color: c.textMuted },
  sub: { fontFamily: fonts.sans, fontSize: dense ? 11 : large ? 15 : 12, color: c.textMuted },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full, borderWidth: 1, maxWidth: 110, flexShrink: 0 },
  badgeText: { fontFamily: fonts.ui, fontSize: dense ? 10 : large ? 13 : 11, fontWeight: '700' },
});
