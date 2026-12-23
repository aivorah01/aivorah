import React, { useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { Btn, Pill, type Ui } from '../../../../features/assessment/ui';
import { ADULT_STATE, stateColor } from '../../../../features/assessment/words';
import type { LearnerList, LearnerRow } from '../../../../features/assessment/types';

const PAGE = 50;
const classOf = (l: LearnerRow) => {
  const grade = String(l.grade || '').replace(/^(grade|class)\s*/i, '');
  return grade ? `Grade ${grade}${l.section ? ` ${l.section}` : ''}` : 'No class';
};

export default function LearnerTable({ ui, colors, list, isParent, onOpen }: {
  ui: Ui; colors: AppColors; list: LearnerList; isParent: boolean; onOpen: (l: LearnerRow) => void;
}) {
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const titles = useMemo(() => new Map(list.concepts.map((c) => [c.id, c.title])), [list]);
  const classes = useMemo(() => [...new Set(list.learners.map(classOf))].sort(), [list]);
  const found = list.learners.filter((l) => (!group || classOf(l) === group) && l.name.toLowerCase().includes(search.trim().toLowerCase()));

  if (!list.learners.length) {
    return (
      <View style={ui.center} testID="results-empty">
        <Text style={ui.title}>{isParent ? 'No results to show' : 'No students to show'}</Text>
        <Text style={[ui.muted, { textAlign: 'center' }]}>
          {isParent ? 'Skill Checks are for Grades 3 to 5. When your child finishes one, the result will be here.' : 'Skill Checks are for Grades 3 to 5. Students in those classes will be listed here.'}
        </Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 14 }}>
      {!isParent && (
        <>
          <TextInput style={ui.input} value={search} onChangeText={(v) => { setSearch(v); setLimit(PAGE); }} placeholder="Find a student" placeholderTextColor={colors.textDim} accessibilityLabel="Find a student" testID="results-search" />
          {classes.length > 1 && (
            <View style={ui.row}>
              {['', ...classes].map((c) => <Btn key={c || 'all'} ui={ui} colors={colors} label={c || 'All classes'} selected={group === c} onPress={() => { setGroup(c); setLimit(PAGE); }} />)}
            </View>
          )}
        </>
      )}
      {!found.length && <Text style={ui.muted}>No student matches.</Text>}
      {found.slice(0, limit).map((l) => (
        <TouchableOpacity key={l.id} testID={`learner-${l.id}`} style={ui.card} onPress={() => onOpen(l)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Open results for ${l.name}`}>
          <View style={[ui.row, { justifyContent: 'space-between' }]}>
            <Text style={ui.title}>{l.name}</Text>
            <Text style={ui.muted}>{classOf(l)}</Text>
          </View>
          {l.results.length ? (
            <View style={ui.row}>
              {l.results.map((r) => <Pill key={r.conceptId} ui={ui} label={`${titles.get(r.conceptId) || r.conceptId}: ${ADULT_STATE[r.state]}`} color={stateColor(r.state, colors)} />)}
            </View>
          ) : <Text style={ui.muted}>No check finished yet</Text>}
        </TouchableOpacity>
      ))}
      {found.length > limit && <Btn ui={ui} colors={colors} label={`Show more (${found.length - limit} left)`} onPress={() => setLimit(limit + PAGE)} />}
    </View>
  );
}
