// Every student's practice tests, for all classes, searchable by student, topic or subject.
import React, { useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { Btn, Pill, type Ui } from '../../../../features/assessment/ui';
import { showDate } from '../../../../features/assessment/words';
import { LEVEL, LEVELS, levelColor } from '../../../../features/practice/words';
import type { PracticeRow } from '../../../../features/practice/types';
import { byClass, classOf } from '../classOf';

const PAGE = 50;
const TOPICS = 4;
// What needs a look comes first.
const ORDER = { needs_practice: 0, growing: 1, strong: 2, not_enough: 3 } as const;

export default function PracticeTable({ ui, colors, learners, isParent, onOpen }: {
  ui: Ui; colors: AppColors; learners: PracticeRow[]; isParent: boolean; onOpen: (l: PracticeRow, topic: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const classes = useMemo(() => [...new Set(learners.map(classOf))].sort(byClass), [learners]);
  const word = search.trim().toLowerCase();
  // Students who have taken a test come first, the newest test on top.
  const found = useMemo(() => learners
    .map((l) => ({ l, named: l.name.toLowerCase().includes(word), topics: word ? l.topics.filter((t) => `${t.topic} ${t.subject}`.toLowerCase().includes(word)) : [] }))
    .filter(({ l, named, topics }) => (!group || classOf(l) === group) && (named || topics.length > 0))
    .sort((a, b) => String(b.l.lastAt || '').localeCompare(String(a.l.lastAt || '')) || a.l.name.localeCompare(b.l.name)), [learners, group, word]);

  if (!learners.length) {
    return (
      <View style={ui.center} testID="practice-empty">
        <Text style={ui.title}>{isParent ? 'No child linked yet' : 'No students to show'}</Text>
        <Text style={[ui.muted, { textAlign: 'center' }]}>{isParent ? 'Link your child in My Kids. Practice test results will be here.' : 'Students in your classes will be listed here.'}</Text>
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
      {!found.length && <Text style={ui.muted}>No student, topic or subject matches.</Text>}
      {found.slice(0, limit).map(({ l, named, topics }) => {
        const shown = topics.length ? topics : [...l.topics].sort((a, b) => ORDER[a.level] - ORDER[b.level]);
        return (
          <TouchableOpacity key={l.id} testID={`practice-${l.id}`} style={ui.card} onPress={() => onOpen(l, named ? '' : search.trim())} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Open practice tests of ${l.name}`}>
            <View style={[ui.row, { justifyContent: 'space-between' }]}>
              <Text style={ui.title}>{l.name}</Text>
              <Text style={ui.muted}>{classOf(l)}</Text>
            </View>
            {l.tests ? (
              <>
                <Text style={ui.muted}>
                  {l.tests} test{l.tests === 1 ? '' : 's'}, last on {showDate(l.lastAt)}. {LEVELS.map((x) => [x, l.topics.filter((t) => t.level === x).length] as const).filter(([, n]) => n > 0).map(([x, n]) => `${LEVEL[x].label}: ${n}`).join(', ')}.
                </Text>
                <View style={ui.row}>
                  {shown.slice(0, TOPICS).map((t) => <Pill key={`${t.subject}|${t.topic}`} ui={ui} label={`${t.topic}: ${LEVEL[t.level].label}`} color={levelColor(t.level, colors)} />)}
                  {shown.length > TOPICS && <Text style={ui.muted}>and {shown.length - TOPICS} more</Text>}
                </View>
              </>
            ) : <Text style={ui.muted}>No practice test finished yet</Text>}
          </TouchableOpacity>
        );
      })}
      {found.length > limit && <Btn ui={ui} colors={colors} label={`Show more (${found.length - limit} left)`} onPress={() => setLimit(limit + PAGE)} />}
    </View>
  );
}
