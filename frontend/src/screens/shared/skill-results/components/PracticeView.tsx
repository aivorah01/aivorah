// One student's practice tests: each topic, each test and every answer.
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import { Btn, LoadBox, Pill, type Ui } from '../../../../features/assessment/ui';
import { showDate } from '../../../../features/assessment/words';
import { practiceApi } from '../../../../features/practice/api';
import { Choices, OutcomeCounts } from '../../../../features/practice/ui';
import { howAnswered, LEVEL, levelColor, OUTCOME, outcomeColor } from '../../../../features/practice/words';
import type { PracticeAnswer, PracticeDetail, PracticeTest, PracticeTopic } from '../../../../features/practice/types';

const TESTS = 3;

export default function PracticeView({ ui, colors, learnerId, asParent, find = '', onLoaded }: {
  ui: Ui; colors: AppColors; learnerId: string; asParent: boolean; find?: string; onLoaded?: (d: PracticeDetail) => void;
}) {
  const [data, setData] = useState<PracticeDetail | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(find);
  const [subject, setSubject] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { const d = await practiceApi.learner(learnerId, asParent); setData(d); onLoaded?.(d); } catch (err: any) { setError(err?.message || 'Could not load the practice tests.'); }
  }, [learnerId, asParent, onLoaded]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when the student opens
  useEffect(() => { void load(); }, [load]);

  if (!data) return <LoadBox ui={ui} colors={colors} error={error} onRetry={load} />;
  if (!data.topics.length) return <View style={ui.center} testID="practice-none"><Text style={[ui.muted, { textAlign: 'center' }]}>No practice test finished yet. Practice tests are in My Learning Paths, at the end of each topic.</Text></View>;

  const subjects = [...new Set(data.topics.map((t) => t.subject))].sort();
  const word = search.trim().toLowerCase();
  const topics = data.topics.filter((t) => (!subject || t.subject === subject) && `${t.topic} ${t.subject}`.toLowerCase().includes(word));
  return (
    <View style={{ gap: 16 }} testID="practice-view">
      <OutcomeCounts counts={data.counts} colors={colors} />
      <Text style={ui.muted}>
        These numbers use the two newest tests of each topic. Right with help means the student opened the hint or needed another try.
        {data.counts.rightUnknown > 0 ? ' Some older tests did not record hints and tries.' : ''}
        {data.limited ? ' Only the 100 newest tests are shown.' : ''}
      </Text>
      <TextInput style={ui.input} value={search} onChangeText={setSearch} placeholder="Find a topic or subject" placeholderTextColor={colors.textDim} accessibilityLabel="Find a topic or subject" testID="topic-search" />
      {subjects.length > 1 && (
        <View style={ui.row}>
          {['', ...subjects].map((s) => <Btn key={s || 'all'} ui={ui} colors={colors} label={s || 'All subjects'} selected={subject === s} onPress={() => setSubject(s)} />)}
        </View>
      )}
      {!topics.length && <Text style={ui.muted}>No topic matches.</Text>}
      {topics.map((t) => <Topic key={`${t.subject}|${t.topic}|${t.grade}`} ui={ui} colors={colors} topic={t} />)}
    </View>
  );
}

function Topic({ ui, colors, topic }: { ui: Ui; colors: AppColors; topic: PracticeTopic }) {
  const [all, setAll] = useState(false);
  const { counts: c } = topic;
  return (
    <View style={ui.card} testID={`topic-${topic.topic}`}>
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Text style={[ui.title, { flexShrink: 1 }]}>{topic.topic}</Text>
        <Pill ui={ui} label={LEVEL[topic.level].label} color={levelColor(topic.level, colors)} />
      </View>
      <Text style={ui.muted}>{topic.subject}, {/^\d+$/.test(topic.grade) ? `Grade ${topic.grade}` : topic.grade}. {LEVEL[topic.level].help}</Text>
      {c.answers > 0 && (
        <Text style={ui.text}>
          Of {c.answers} answers: {c.rightAlone} right alone, {c.rightWithHelp} right with help, {c.wrong} wrong{c.rightUnknown ? `, ${c.rightUnknown} right but not known how` : ''}.
        </Text>
      )}
      {(all ? topic.tests : topic.tests.slice(0, TESTS)).map((t) => <Test key={t.id} ui={ui} colors={colors} test={t} />)}
      {topic.tests.length > TESTS && <Btn ui={ui} colors={colors} label={all ? 'Show fewer tests' : `Show all ${topic.tests.length} tests`} onPress={() => setAll(!all)} />}
    </View>
  );
}

function Test({ ui, colors, test }: { ui: Ui; colors: AppColors; test: PracticeTest }) {
  const [open, setOpen] = useState(false);
  const line = `${showDate(test.at)}: ${test.score}%, ${test.correct} of ${test.total} right`;
  if (!test.questions.length) return <Text style={ui.muted}>{line}. Only the mark was saved for this older test.</Text>;
  return (
    <View style={{ borderWidth: 1, borderColor: colors.borderColor, borderRadius: 12 }}>
      <TouchableOpacity testID={`test-${test.id}`} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${line}. ${open ? 'Hide' : 'See'} the answers`} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={ui.text}>{line}</Text>
          <Text style={ui.muted}>{test.counts.rightAlone} alone, {test.counts.rightWithHelp} with help, {test.counts.wrong} wrong</Text>
        </View>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
      </TouchableOpacity>
      {open && test.questions.map((q, i) => <Answer key={i} ui={ui} colors={colors} q={q} n={i + 1} />)}
    </View>
  );
}

function Answer({ ui, colors, q, n }: { ui: Ui; colors: AppColors; q: PracticeAnswer; n: number }) {
  const color = outcomeColor(q.outcome, colors);
  const firstWas = q.firstAnswer && q.firstAnswer !== q.answer;
  return (
    <View testID={`answer-${n}`} style={{ borderTopWidth: 1, borderTopColor: colors.borderColor, padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <Feather name={OUTCOME[q.outcome].icon} size={15} color={color} />
        <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textMain }}>{OUTCOME[q.outcome].adult}</Text>
        <Text style={[ui.muted, { flexShrink: 1 }]}>{howAnswered(q)}</Text>
      </View>
      <Text style={ui.text}>{n}. {q.question}</Text>
      {q.options.length ? <Choices options={q.options} answer={q.answer} firstAnswer={q.firstAnswer} correct={q.correctAnswer} colors={colors} /> : (
        <View style={{ gap: 2 }}>
          {!!firstWas && <Text style={ui.muted}>First answer: {q.firstAnswer}</Text>}
          <Text style={ui.muted}>{q.type === 'spoken' ? 'The student said' : 'Answer'}: <Text style={{ color: colors.textMain }}>{q.answer || 'nothing written'}</Text></Text>
          {!!q.correctAnswer && q.outcome !== 'rightAlone' && <Text style={ui.muted}>Right answer: <Text style={{ color: colors.textMain, fontWeight: '700' }}>{q.correctAnswer}</Text></Text>}
        </View>
      )}
      {!!q.hintShown && !!q.hint && q.type !== 'spoken' && <Text style={ui.muted}>Hint seen: {q.hint}</Text>}
      {!!q.reasoning && <Text style={ui.muted}>The student&apos;s reason: {q.reasoning}</Text>}
      {!!q.feedback && <Text style={ui.muted}>Aivorah&apos;s feedback: {q.feedback}</Text>}
    </View>
  );
}
