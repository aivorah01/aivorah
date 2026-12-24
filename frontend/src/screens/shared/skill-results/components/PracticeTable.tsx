// The students to choose from: first a class, then a student. The results open
// when a student is chosen. A search also finds a student by topic or subject.
import React, { useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import { Btn, Pill, type Ui } from '../../../../features/assessment/ui';
import { ADULT_STATE, showDate, stateColor } from '../../../../features/assessment/words';
import { classOf } from '../../../../features/practice/classOf';
import { doneText, hasResult, LEVEL, levelColor } from '../../../../features/practice/words';
import type { PracticeRow } from '../../../../features/practice/types';

const PAGE = 50;
const TOPICS = 4;

export default function PracticeTable({ ui, colors, learners, group, isParent, onOpen }: {
  ui: Ui; colors: AppColors; learners: PracticeRow[]; group: string; isParent: boolean; onOpen: (l: PracticeRow, topic: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const word = search.trim().toLowerCase();
  // Students with a result come first, then by name.
  const found = useMemo(() => learners
    .map((l) => ({
      l, named: l.name.toLowerCase().includes(word),
      topics: word ? l.topics.filter((t) => `${t.topic} ${t.subject}`.toLowerCase().includes(word)) : [],
      checks: word ? l.checks.filter((c) => `${c.title} mathematics`.toLowerCase().includes(word)) : [],
    }))
    .filter(({ l, named, topics, checks }) => (!group || classOf(l) === group) && (named || topics.length + checks.length > 0))
    .sort((a, b) => Number(hasResult(b.l.measures)) - Number(hasResult(a.l.measures)) || a.l.name.localeCompare(b.l.name)), [learners, group, word]);

  if (!learners.length) {
    return (
      <View style={ui.center} testID="practice-empty">
        <Text style={ui.title}>{isParent ? 'No child linked yet' : 'No students to show'}</Text>
        <Text style={[ui.muted, { textAlign: 'center' }]}>{isParent ? 'Link your child in My Kids. The results will be here.' : 'Students in your classes will be listed here.'}</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 14 }}>
      <Text style={ui.title}>{isParent ? 'Choose a child' : `Choose a student${group ? ` in ${group}` : ''}`}</Text>
      <TextInput style={ui.input} value={search} onChangeText={(v) => { setSearch(v); setLimit(PAGE); }} placeholder={isParent ? 'Find a child, topic or subject' : 'Find a student, topic or subject'} placeholderTextColor={colors.textDim} accessibilityLabel={isParent ? 'Find a child, topic or subject' : 'Find a student, topic or subject'} testID="practice-search" />
      {!found.length && <Text style={ui.muted}>{isParent ? 'No child, topic or subject matches.' : 'No student, topic or subject matches.'}</Text>}
      <View style={[ui.grid, { gap: 12 }]}>
        {found.slice(0, limit).map(({ l, named, topics, checks }) => {
          const matches = [
            ...topics.map((t) => ({ key: `${t.subject}|${t.topic}`, label: `${t.topic}: ${LEVEL[t.level].label}`, color: levelColor(t.level, colors) })),
            ...checks.map((c) => ({ key: c.conceptId, label: `${c.title}: ${ADULT_STATE[c.state]}`, color: stateColor(c.state, colors) })),
          ];
          return (
            <TouchableOpacity key={l.id} testID={`practice-${l.id}`} style={[ui.card, { flexGrow: 1, flexBasis: 300, padding: 14, gap: 8 }]} onPress={() => onOpen(l, named ? '' : search.trim())} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Open the results of ${l.name}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={ui.title}>{l.name}</Text>
                  <Text style={ui.muted}>{classOf(l)}</Text>
                  <Text style={ui.muted}>{doneText(l)}</Text>
                  {!!l.lastAt && <Text style={ui.muted}>Last practice test on {showDate(l.lastAt)}</Text>}
                </View>
                <Feather name="chevron-right" size={20} color={colors.textMuted} />
              </View>
              {matches.length > 0 && (
                <View style={ui.row}>
                  {matches.slice(0, TOPICS).map((t) => <Pill key={t.key} ui={ui} label={t.label} color={t.color} />)}
                  {matches.length > TOPICS && <Text style={ui.muted}>and {matches.length - TOPICS} more</Text>}
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
      {found.length > limit && <Btn ui={ui} colors={colors} label={`Show more (${found.length - limit} left)`} onPress={() => setLimit(limit + PAGE)} />}
    </View>
  );
}
