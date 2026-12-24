// Every student's results as bars, for all classes, searchable by student, topic or subject.
import React, { useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { Btn, Parts, Pill, type Ui } from '../../../../features/assessment/ui';
import { ADULT_STATE, showDate, stateColor } from '../../../../features/assessment/words';
import { hasResult, LEVEL, levelColor } from '../../../../features/practice/words';
import ResultCharts from '../../../../features/practice/ResultCharts';
import type { PracticeList, PracticeRow } from '../../../../features/practice/types';
import { byClass, classOf } from '../../../../features/practice/classOf';

const PAGE = 50;
const TOPICS = 4;
// What needs a look comes first.
const ORDER = { needs_practice: 0, growing: 1, strong: 2, not_enough: 3 } as const;

export default function PracticeTable({ ui, colors, results, isParent, onOpen }: {
  ui: Ui; colors: AppColors; results: PracticeList; isParent: boolean; onOpen: (l: PracticeRow, topic: string) => void;
}) {
  const { learners } = results;
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const classes = useMemo(() => [...new Set(learners.map(classOf))].sort(byClass), [learners]);
  const chart = group ? results.classes?.find((c) => classOf(c) === group) : results;
  const word = search.trim().toLowerCase();
  // Students who have taken a test come first, the newest test on top.
  const found = useMemo(() => learners
    .map((l) => ({
      l, named: l.name.toLowerCase().includes(word),
      topics: word ? l.topics.filter((t) => `${t.topic} ${t.subject}`.toLowerCase().includes(word)) : [],
      checks: word ? l.checks.filter((c) => `${c.title} mathematics`.toLowerCase().includes(word)) : [],
    }))
    .filter(({ l, named, topics, checks }) => (!group || classOf(l) === group) && (named || topics.length + checks.length > 0))
    .sort((a, b) => Number(hasResult(b.l.measures)) - Number(hasResult(a.l.measures)) || String(b.l.lastAt || '').localeCompare(String(a.l.lastAt || '')) || a.l.name.localeCompare(b.l.name)), [learners, group, word]);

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
      <TextInput style={ui.input} value={search} onChangeText={(v) => { setSearch(v); setLimit(PAGE); }} placeholder="Find a student, topic or subject" placeholderTextColor={colors.textDim} accessibilityLabel="Find a student, topic or subject" testID="practice-search" />
      {!isParent && classes.length > 1 && (
        <View style={ui.row}>
          {['', ...classes].map((c) => <Btn key={c || 'all'} ui={ui} colors={colors} label={c || 'All classes'} selected={group === c} onPress={() => { setGroup(c); setLimit(PAGE); }} />)}
        </View>
      )}
      {!word && chart && (
        <ResultCharts key={group || 'all'} ui={ui} colors={colors} title={group || (classes.length > 1 ? 'All classes' : 'The whole class')} subjects={chart.subjects} classes={group ? [] : results.classes} chaptersComplete={results.chaptersComplete} group />
      )}
      {!found.length && <Text style={ui.muted}>No student, topic or subject matches.</Text>}
      {found.slice(0, limit).map(({ l, named, topics, checks }) => {
        const some = topics.length + checks.length > 0;
        const shown = [
          ...(some ? topics : [...l.topics].sort((a, b) => ORDER[a.level] - ORDER[b.level])).map((t) => ({ key: `${t.subject}|${t.topic}`, label: `${t.topic}: ${LEVEL[t.level].label}`, color: levelColor(t.level, colors) })),
          ...(some ? checks : l.checks).map((c) => ({ key: c.conceptId, label: `${c.title}: ${ADULT_STATE[c.state]}`, color: stateColor(c.state, colors) })),
        ];
        return (
          <TouchableOpacity key={l.id} testID={`practice-${l.id}`} style={ui.card} onPress={() => onOpen(l, named ? '' : search.trim())} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Open the results of ${l.name}`}>
            <View style={[ui.row, { justifyContent: 'space-between' }]}>
              <Text style={ui.title}>{l.name}</Text>
              <Text style={ui.muted}>{classOf(l)}</Text>
            </View>
            {shown.length ? (
              <>
                {!!l.lastAt && <Text style={ui.muted}>Last practice test on {showDate(l.lastAt)}</Text>}
                {hasResult(l.measures) && <Parts ui={ui} colors={colors} mastery={l.measures} compact />}
                <View style={ui.row}>
                  {shown.slice(0, TOPICS).map((t) => <Pill key={t.key} ui={ui} label={t.label} color={t.color} />)}
                  {shown.length > TOPICS && <Text style={ui.muted}>and {shown.length - TOPICS} more</Text>}
                </View>
              </>
            ) : <Text style={ui.muted}>No result yet</Text>}
          </TouchableOpacity>
        );
      })}
      {found.length > limit && <Btn ui={ui} colors={colors} label={`Show more (${found.length - limit} left)`} onPress={() => setLimit(limit + PAGE)} />}
    </View>
  );
}
