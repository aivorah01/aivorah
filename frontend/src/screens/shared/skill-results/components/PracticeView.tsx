// One student's results on one page: the five parts as bars, then each practice
// topic with every answer, and each Skill Check skill.
import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import { Btn, LoadBox, Parts, Pill, type Ui } from '../../../../features/assessment/ui';
import { showDate } from '../../../../features/assessment/words';
import { skillResultsApi } from '../../../../features/assessment/api';
import type { LearnerConcept } from '../../../../features/assessment/types';
import { practiceApi } from '../../../../features/practice/api';
import Improvement from '../../../../features/practice/Improvement';
import ResultCharts from '../../../../features/practice/ResultCharts';
import { Choices, OutcomeBar, OutcomeKey } from '../../../../features/practice/ui';
import { howAnswered, LEVEL, levelColor, OUTCOME, outcomeColor } from '../../../../features/practice/words';
import type { PracticeAnswer, PracticeDetail, PracticeTest, PracticeTopic } from '../../../../features/practice/types';
import LessonsDone from './LessonsDone';
import SkillCard from './SkillCard';

const TESTS = 3;

export default function PracticeView({ ui, colors, learnerId, asParent, find = '', onLoaded }: {
  ui: Ui; colors: AppColors; learnerId: string; asParent: boolean; find?: string; onLoaded?: (d: PracticeDetail) => void;
}) {
  const [data, setData] = useState<(PracticeDetail & { skills: LearnerConcept[] }) | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(find);
  const [subject, setSubject] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      const [d, checks] = await Promise.all([practiceApi.learner(learnerId, asParent), skillResultsApi.learner(learnerId, asParent)]);
      setData({ ...d, skills: checks.concepts });
      onLoaded?.(d);
    } catch (err: any) { setError(err?.message || 'Could not load the results.'); }
  }, [learnerId, asParent, onLoaded]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when the student opens
  useEffect(() => { void load(); }, [load]);

  if (!data) return <LoadBox ui={ui} colors={colors} error={error} onRetry={load} />;
  if (!data.topics.length && !data.skills.length) return <View style={ui.center} testID="practice-none"><Text style={[ui.muted, { textAlign: 'center' }]}>No result yet. Practice tests are in My Learning Paths, at the end of each topic. Skill Checks are for Grades 3 to 5.</Text></View>;

  const subjects = [...new Set([...data.topics, ...data.skills].map((t) => t.subject))].sort();
  const word = search.trim().toLowerCase();
  const topics = data.topics.filter((t) => (!subject || t.subject === subject) && `${t.topic} ${t.subject}`.toLowerCase().includes(word));
  const skills = data.skills.filter((s) => (!subject || s.subject === subject) && `${s.title} ${s.subject}`.toLowerCase().includes(word));
  return (
    <View style={{ gap: 16 }} testID="practice-view">
      <Done ui={ui} colors={colors} data={data} />
      <View style={ui.card} testID="overall">
        <Text style={ui.title}>All results together</Text>
        <Parts ui={ui} colors={colors} mastery={data.measures} />
      </View>
      <Improvement ui={ui} colors={colors} topics={data.topics} />
      <ResultCharts ui={ui} colors={colors} title="By subject and chapter" subjects={data.subjects} classes={data.classes} chaptersComplete={data.chaptersComplete} />
      <Text style={ui.muted}>
        The bars join practice tests and Skill Checks, and use the two newest tests of each topic. No answers yet means that no question has measured that part.
        {data.counts.rightUnknown > 0 ? ' Some older tests did not record hints and tries.' : ''}
        {data.limited ? ' Only the 100 newest tests are shown.' : ''}
      </Text>
      <TextInput style={ui.input} value={search} onChangeText={setSearch} placeholder="Find a topic or subject" placeholderTextColor={colors.textDim} accessibilityLabel="Find a topic or subject" testID="topic-search" />
      {subjects.length > 1 && (
        <View style={ui.row}>
          {['', ...subjects].map((s) => <Btn key={s || 'all'} ui={ui} colors={colors} label={s || 'All subjects'} selected={subject === s} onPress={() => setSubject(s)} />)}
        </View>
      )}
      {!topics.length && !skills.length && <Text style={ui.muted}>No topic matches.</Text>}
      {topics.map((t) => <Topic key={`${t.subject}|${t.topic}|${t.grade}`} ui={ui} colors={colors} topic={t} />)}
      {skills.map((s) => <SkillCard key={s.id} ui={ui} colors={colors} concept={s} />)}
      {data.skills.length > 0 && <LessonsDone ui={ui} learnerId={learnerId} asParent={asParent} />}
    </View>
  );
}

/** How much the student has done so far. */
function Done({ ui, colors, data }: { ui: Ui; colors: AppColors; data: PracticeDetail & { skills: LearnerConcept[] } }) {
  const finished = data.skills.flatMap((s) => s.timeline.map((t) => t.completedAt));
  const last = [...data.topics.map((t) => t.lastAt), ...finished].filter(Boolean).sort().at(-1);
  const facts: [string, number][] = [
    ['Practice tests done', data.topics.reduce((n, t) => n + t.total, 0)],
    ['Topics practised', data.topics.length],
    ['Subjects', new Set([...data.topics, ...data.skills.filter((s) => s.timeline.length)].map((t) => t.subject)).size],
    ['Skill Checks done', finished.length],
  ];
  return (
    <View style={ui.card} testID="done">
      <Text style={ui.title}>Done so far</Text>
      <View style={[ui.row, { alignItems: 'stretch' }]}>
        {facts.map(([label, n]) => (
          <View key={label} accessible accessibilityLabel={`${label}: ${n}`} style={{ flexGrow: 1, flexBasis: 130, borderWidth: 1, borderColor: colors.borderColor, borderRadius: 12, padding: 12, gap: 2 }}>
            <Text style={{ fontSize: 22, fontWeight: '800', color: colors.textMain }}>{n}</Text>
            <Text style={ui.muted}>{label}</Text>
          </View>
        ))}
      </View>
      {!!last && <Text style={ui.muted}>Last activity on {showDate(last)}</Text>}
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
        <>
          <Parts ui={ui} colors={colors} mastery={topic.measures} />
          <Text style={[ui.text, { fontWeight: '700' }]}>Tests so far</Text>
          <OutcomeKey counts={c} colors={colors} />
        </>
      )}
      {(all ? topic.tests : topic.tests.slice(0, TESTS)).map((t) => <Test key={t.id} ui={ui} colors={colors} test={t} />)}
      {topic.tests.length > TESTS && <Btn ui={ui} colors={colors} label={all ? 'Show fewer tests' : `Show all ${topic.tests.length} tests`} onPress={() => setAll(!all)} />}
    </View>
  );
}

function Test({ ui, colors, test }: { ui: Ui; colors: AppColors; test: PracticeTest }) {
  const [open, setOpen] = useState(false);
  const line = showDate(test.at);
  if (!test.questions.length) {
    return (
      <View style={{ gap: 5 }}>
        <Text style={ui.muted}>{line}. Only the mark was saved for this older test.</Text>
        <View accessible accessibilityLabel={`${test.score}%`} style={ui.track}><View style={[ui.fill, { width: `${test.score}%`, backgroundColor: colors.accentGreen }]} /></View>
      </View>
    );
  }
  return (
    <View style={{ borderWidth: 1, borderColor: colors.borderColor, borderRadius: 12 }}>
      <TouchableOpacity testID={`test-${test.id}`} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${line}: ${test.correct} of ${test.total} right. ${open ? 'Hide' : 'See'} the answers`} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }}>
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={ui.text}>{line}</Text>
          <OutcomeBar counts={test.counts} colors={colors} />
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
