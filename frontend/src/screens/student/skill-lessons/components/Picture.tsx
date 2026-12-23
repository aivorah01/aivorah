// The drawings in a lesson, made of plain boxes so they stay sharp at any size.
import React from 'react';
import { Text, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import type { Visual } from '../../../../features/lessons/types';

const times = (n: number) => Array.from({ length: n }, (_, i) => i);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function describe(v: Visual): string {
  switch (v.kind) {
    case 'blocks': return [v.hundreds && plural(v.hundreds, 'big square'), v.tens && plural(v.tens, 'stick'), v.ones && plural(v.ones, 'small cube')].filter(Boolean).join(', ');
    case 'groups': return `${plural(v.groups, 'group')} of ${v.size}${v.left ? `, ${v.left} left over` : ''}`;
    case 'array': return `${plural(v.rows, 'row')} with ${v.cols} in each row`;
    case 'parts': return `${v.shaded} of ${plural(v.total, 'equal part')} coloured`;
    default: return v.text;
  }
}

export default function Picture({ visual: v, colors: c }: { visual: Visual; colors: AppColors }) {
  const dot = (key: number | string, faded = false) => <View key={key} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: faded ? 'transparent' : c.primary, borderWidth: 2, borderColor: faded ? c.accentOrange : c.primary }} />;
  const cell = (key: number | string, size: number, color: string) => <View key={key} style={{ width: size, height: size, borderWidth: 1, borderColor: c.cardDark, backgroundColor: color }} />;
  const wrap = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 12, alignItems: 'flex-end' as const };
  const drawing = () => {
    switch (v.kind) {
      case 'blocks': return (
        <View style={wrap}>
          {times(v.hundreds).map((h) => <View key={`h${h}`} style={{ width: 80, height: 80, flexDirection: 'row', flexWrap: 'wrap' }}>{times(100).map((i) => cell(i, 8, c.accentBlue))}</View>)}
          {times(v.tens).map((t) => <View key={`t${t}`}>{times(10).map((i) => cell(i, 8, c.accentGreen))}</View>)}
          {!!v.ones && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, maxWidth: 130 }}>{times(v.ones).map((o) => cell(`o${o}`, 12, c.accentOrange))}</View>}
        </View>
      );
      case 'groups': return (
        <View style={wrap}>
          {times(v.groups).map((g) => (
            <View key={g} style={{ borderWidth: 2, borderColor: c.borderColor, borderRadius: 16, padding: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: 96, minWidth: 48, justifyContent: 'center' }}>{times(v.size).map((i) => dot(i))}</View>
          ))}
          {!!v.left && (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 13, color: c.textMuted }}>Left over</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: 120 }}>{times(v.left).map((i) => dot(`l${i}`, true))}</View>
            </View>
          )}
        </View>
      );
      case 'array': return <View style={{ gap: 8 }}>{times(v.rows).map((r) => <View key={r} style={{ flexDirection: 'row', gap: 8 }}>{times(v.cols).map((i) => dot(i))}</View>)}</View>;
      case 'parts': return (
        <View style={{ flexDirection: 'row', width: '100%', maxWidth: 360, height: 52, borderWidth: 2, borderColor: c.textMuted, borderRadius: 6, overflow: 'hidden' }}>
          {times(v.total).map((i) => <View key={i} style={{ flex: 1, borderLeftWidth: i ? 2 : 0, borderColor: c.textMuted, backgroundColor: i < v.shaded ? c.primary : 'transparent' }} />)}
        </View>
      );
      default: return <Text style={{ fontSize: 26, fontWeight: '700', color: c.textHeading }}>{v.text}</Text>;
    }
  };
  return <View accessible accessibilityRole="image" accessibilityLabel={describe(v)} testID={`picture-${v.kind}`} style={{ paddingVertical: 8 }}>{drawing()}</View>;
}
