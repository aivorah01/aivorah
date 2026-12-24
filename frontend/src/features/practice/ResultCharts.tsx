// Results compared as bars: by class, by subject and by chapter. One part of the
// result at a time, so the bars can be compared; a tap opens all five parts and
// what is inside (the subjects of a class, the chapters of a subject, the topics
// of a chapter).
import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../theme';
import { Btn, Parts, type Ui } from '../assessment/ui';
import { DIMENSION, DIMENSIONS, percent } from '../assessment/words';
import type { Dimension } from '../assessment/types';
import { byClass, classOf } from './classOf';
import { hasResult } from './words';
import type { ChapterResult, ClassResult, Measures, SubjectResult } from './types';

const ROWS = 8;
type By = 'class' | 'subject' | 'chapter';
type Row = { key: string; label: string; note: string; measures: Measures; inside: Row[]; topics: string[] };

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const notes = (...parts: (string | false | null)[]) => parts.filter(Boolean).join(', ');

function chapterName(c: ChapterResult) {
  if (c.kind === 'skill_check') return 'Skill Checks';
  if (c.kind === 'other' || !c.chapter) return 'Other topics';
  return c.chapterNo === null || /^(chapter|unit|\d)/i.test(c.chapter) ? c.chapter : `Chapter ${c.chapterNo}: ${c.chapter}`;
}
const chapterRow = (subject: string, c: ChapterResult, group: boolean, withSubject: boolean): Row => ({
  key: [subject, c.kind, c.grade, c.chapterNo, c.chapter].join('|'), label: chapterName(c), measures: c.measures, inside: [], topics: c.topics,
  note: notes(withSubject && subject, c.grade, many(c.topics.length, c.kind === 'skill_check' ? 'skill' : 'topic'), group && many(c.students, 'student')),
});
const subjectRow = (s: SubjectResult, group: boolean): Row => ({
  key: s.subject, label: s.subject, measures: s.measures, topics: [], note: notes(group && many(s.students, 'student')),
  inside: s.chapters.map((c) => chapterRow(s.subject, c, group, false)),
});
const classRow = (c: ClassResult, group: boolean): Row => ({
  key: classOf(c), label: classOf(c), measures: c.measures, topics: [], inside: c.subjects.map((s) => subjectRow(s, group)),
  note: group ? `${c.tested} of ${many(c.students, 'student')} with a result` : '',
});

/** `group`: these are the results of many students, not of one. */
export default function ResultCharts({ ui, colors, title, subjects = [], classes = [], chaptersComplete = true, group = false }: {
  ui: Ui; colors: AppColors; title: string; subjects?: SubjectResult[]; classes?: ClassResult[]; chaptersComplete?: boolean; group?: boolean;
}) {
  const views: [By, string][] = [...(classes.length > 1 ? [['class', 'By class'] as [By, string]] : []), ['subject', 'By subject'], ['chapter', 'By chapter']];
  const [picked, setPicked] = useState<By | null>(null);
  const [measure, setMeasure] = useState<Dimension>('accuracy');
  const [subject, setSubject] = useState('');
  const [open, setOpen] = useState('');
  const [all, setAll] = useState(false);
  if (!subjects.length) return null;

  const by = views.some(([id]) => id === picked) ? picked! : views[0][0];
  const chosen = subjects.some((s) => s.subject === subject) ? subject : '';
  // Classes without a result come last, so a long list does not hide the others.
  const rows: Row[] = by === 'class' ? [...classes].sort((a, b) => Number(hasResult(b.measures)) - Number(hasResult(a.measures)) || byClass(classOf(a), classOf(b))).map((c) => classRow(c, group))
    : by === 'subject' ? subjects.map((s) => subjectRow(s, group))
      : subjects.filter((s) => !chosen || s.subject === chosen).flatMap((s) => s.chapters.map((c) => chapterRow(s.subject, c, group, !chosen)));
  const view = (next: By) => { setPicked(next); setOpen(''); setAll(false); };

  return (
    <View style={ui.card} testID="result-charts">
      <Text style={ui.title}>{title}</Text>
      <View style={ui.row}>
        {views.map(([id, label]) => <Btn key={id} ui={ui} colors={colors} label={label} selected={by === id} onPress={() => view(id)} testID={`by-${id}`} />)}
      </View>
      <Text style={ui.muted}>What the bars show</Text>
      <View style={ui.row}>
        {DIMENSIONS.map((d) => <Choice key={d} ui={ui} colors={colors} label={DIMENSION[d].label} on={measure === d} onPress={() => setMeasure(d)} testID={`measure-${d}`} />)}
      </View>
      {by === 'chapter' && subjects.length > 1 && (
        <View style={ui.row}>
          {['', ...subjects.map((s) => s.subject)].map((s) => <Choice key={s || 'all'} ui={ui} colors={colors} label={s || 'All subjects'} on={chosen === s} onPress={() => { setSubject(s); setOpen(''); setAll(false); }} testID={`chapters-of-${s || 'all'}`} />)}
        </View>
      )}
      <Text style={ui.muted}>{DIMENSION[measure].help}. {group ? 'Each student counts once. ' : ''}Tap a bar for all the details.</Text>
      {by !== 'subject' && !chaptersComplete && <Text style={ui.muted}>Some chapter names could not be loaded now. Those topics are under Other topics.</Text>}
      <View style={{ gap: 4 }}>
        {(all ? rows : rows.slice(0, ROWS)).map((r) => (
          <View key={r.key} testID={`bar-${r.label}`}>
            <TouchableOpacity onPress={() => setOpen(open === r.key ? '' : r.key)} activeOpacity={0.8} style={{ paddingVertical: 8, minHeight: 44 }} accessibilityRole="button" accessibilityState={{ expanded: open === r.key }} accessibilityLabel={`${notes(r.label, r.note)}. ${DIMENSION[measure].label}: ${valueText(r.measures, measure)}`}>
              <Bar ui={ui} colors={colors} row={r} measure={measure} icon={open === r.key ? 'chevron-up' : 'chevron-down'} />
            </TouchableOpacity>
            {open === r.key && <Details ui={ui} colors={colors} row={r} measure={measure} by={by} />}
          </View>
        ))}
      </View>
      {rows.length > ROWS && !all && <Btn ui={ui} colors={colors} label={`Show all (${rows.length - ROWS} more)`} onPress={() => setAll(true)} testID="bars-all" />}
    </View>
  );
}

const valueText = (m: Measures, d: Dimension) => `${percent(m.scores[d])}${m.below.includes(d) ? ', needs work' : ''}`;

function Bar({ ui, colors, row, measure, icon }: { ui: Ui; colors: AppColors; row: Row; measure: Dimension; icon?: 'chevron-up' | 'chevron-down' }) {
  const score = row.measures.scores[measure];
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <Text style={[ui.muted, { flex: 1 }]}><Text style={{ color: colors.textMain, fontWeight: '700' }}>{row.label}</Text>{row.note ? `  ${row.note}` : ''}</Text>
        <Text style={[ui.muted, { fontWeight: '700' }]}>{valueText(row.measures, measure)}</Text>
        {icon && <Feather name={icon} size={18} color={colors.textMuted} />}
      </View>
      <View style={ui.track}>
        {score !== null && <View style={[ui.fill, { width: `${Math.round(score * 100)}%`, backgroundColor: row.measures.below.includes(measure) ? colors.accentOrange : colors.accentGreen }]} />}
      </View>
    </View>
  );
}

function Details({ ui, colors, row, measure, by }: { ui: Ui; colors: AppColors; row: Row; measure: Dimension; by: By }) {
  return (
    <View style={[ui.note, { gap: 14, marginBottom: 8, backgroundColor: colors.bgDark }]} testID="bar-details">
      {hasResult(row.measures) ? <Parts ui={ui} colors={colors} mastery={row.measures} compact /> : <Text style={ui.muted}>No result yet</Text>}
      {row.inside.length > 0 && <Text style={[ui.text, { fontWeight: '700' }]}>{by === 'class' ? 'Subjects' : 'Chapters'}: {DIMENSION[measure].label}</Text>}
      {row.inside.map((r) => <Bar key={r.key} ui={ui} colors={colors} row={r} measure={measure} />)}
      {row.topics.length > 0 && <Text style={ui.muted}><Text style={{ color: colors.textMain, fontWeight: '700' }}>Inside: </Text>{row.topics.join('; ')}</Text>}
    </View>
  );
}

function Choice({ ui, colors, label, on, onPress, testID }: { ui: Ui; colors: AppColors; label: string; on: boolean; onPress: () => void; testID: string }) {
  return (
    <TouchableOpacity testID={testID} onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}
      style={[ui.pill, { minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderColor: on ? colors.primary : colors.borderColor, borderWidth: on ? 2 : 1 }]}>
      <Text style={[ui.pillText, { color: on ? colors.textMain : colors.textMuted }]}>{label}</Text>
    </TouchableOpacity>
  );
}
