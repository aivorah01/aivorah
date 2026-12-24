// How a student's practice tests change over time: a column for each week or
// month, and each part of the result before and now.
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../theme';
import { Btn, type Ui } from '../assessment/ui';
import { DIMENSION, DIMENSIONS, percent } from '../assessment/words';
import type { Dimension } from '../assessment/types';
import { changeOf, periodsOf, type By, type Change } from './trend';
import type { PracticeTopic } from './types';
import { Choice } from './ui';
import { many } from './words';

const HEIGHT = 120;
const points = (c: Change) => (c.points === 0 ? 'the same' : `${c.points > 0 ? 'up' : 'down'} ${many(Math.abs(c.points), 'point')}`);

export default function Improvement({ ui, colors, topics }: { ui: Ui; colors: AppColors; topics: PracticeTopic[] }) {
  const [by, setBy] = useState<By>('week');
  const [measure, setMeasure] = useState<Dimension>('accuracy');
  const periods = useMemo(() => periodsOf(topics.flatMap((t) => t.tests), by), [topics, by]);
  if (!topics.length) return null;
  const changes = DIMENSIONS.map((d) => ({ d, change: changeOf(periods, d) }));
  const tested = periods.filter((p) => p.tests > 0).length;

  return (
    <View style={ui.card} testID="improvement">
      <Text style={ui.title}>Improvement over time</Text>
      <View style={ui.row}>
        <Btn ui={ui} colors={colors} label="By week" selected={by === 'week'} onPress={() => setBy('week')} testID="trend-week" />
        <Btn ui={ui} colors={colors} label="By month" selected={by === 'month'} onPress={() => setBy('month')} testID="trend-month" />
      </View>
      <View style={ui.row}>
        {DIMENSIONS.map((d) => <Choice key={d} ui={ui} colors={colors} label={DIMENSION[d].label} on={measure === d} onPress={() => setMeasure(d)} testID={`trend-${d}`} />)}
      </View>
      <Text style={ui.muted}>{DIMENSION[measure].help}. {by === 'week' ? 'The last 8 weeks. Each week starts on Monday.' : 'The last 6 months.'}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {periods.map((p) => {
          const score = p.scores[measure];
          return (
            <View key={p.name} testID="trend-column" style={{ flex: 1, alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`${p.name}: ${score === null ? (p.tests ? 'not measured' : 'no test') : `${percent(score)}, ${many(p.tests, 'test')}`}`}>
              <View style={{ height: HEIGHT + 22, width: '100%', alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: 1, borderColor: colors.borderColor }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: score === null ? colors.textMuted : colors.textMain }}>{score === null ? '–' : percent(score)}</Text>
                {score !== null && <View style={{ width: '70%', maxWidth: 32, marginTop: 4, height: Math.max(2, Math.round(score * HEIGHT)), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: colors.accentGreen }} />}
              </View>
              <Text style={{ fontSize: 12, lineHeight: 16, textAlign: 'center', color: colors.textMuted }}>{p.label}</Text>
            </View>
          );
        })}
      </View>
      <Text style={[ui.text, { fontWeight: '700' }]}>Before and now</Text>
      {changes.some((c) => c.change) ? changes.map(({ d, change }) => (
        <View key={d} testID={`change-${d}`} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <Feather name={!change || !change.points ? 'minus' : change.points > 0 ? 'trending-up' : 'trending-down'} size={18} color={!change || !change.points ? colors.textMuted : change.points > 0 ? colors.accentGreen : colors.accentOrange} style={{ marginTop: 2 }} />
          <Text style={[ui.muted, { flex: 1 }]}>
            <Text style={{ color: colors.textMain, fontWeight: '700' }}>{DIMENSION[d].label}: {change ? points(change) : 'not enough tests to compare'}</Text>
            {change ? `  ${percent(change.before.scores[d])} (${change.before.name}), then ${percent(change.now.scores[d])} (${change.now.name})` : ''}
          </Text>
        </View>
      )) : (
        <Text style={ui.muted} testID="trend-too-few">
          {tested ? `There ${tested === 1 ? `is only one ${by}` : `are only a few ${by}s`} with results here, so there is nothing to compare yet. The change shows after a practice test in another ${by}.` : `No practice test in ${by === 'week' ? 'the last 8 weeks' : 'the last 6 months'}.`}
        </Text>
      )}
      <Text style={ui.muted}>From the practice tests in My Learning Paths. Tests can be on different topics, so a small change up or down is normal.</Text>
    </View>
  );
}
