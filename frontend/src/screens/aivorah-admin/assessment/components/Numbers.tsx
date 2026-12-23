// Every share is shown with its counts ("12 of 40"), so a small sample is never mistaken for a trend.
import React from 'react';
import { Text, View } from 'react-native';
import { ADULT_STATE, PURPOSE } from '../../../../features/assessment/words';
import type { Kpis, MasteryState } from '../../../../features/assessment/types';
import type { CaStyles } from '../../current-affairs/styles';
import Table from './Table';

const of = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : 'No data yet');
const counts = (part: number, whole: number, what: string) => `${part} of ${whole} ${what}`;

const part = (n: number, whole: number) => (whole ? `${of(n, whole)} (${n} of ${whole})` : 'No data yet');

export default function Numbers({ styles, kpis: k }: { styles: CaStyles; kpis: Kpis }) {
  const ms = (v: number | null) => (v === null ? 'no data' : `${Math.round(v)} ms`);
  const cards: [string, string, string][] = [
    ['Checks finished', of(k.checks.completed, k.checks.started), counts(k.checks.completed, k.checks.started, 'started checks')],
    ['Students', String(k.learners), 'answered at least one question'],
    ['Right answers', of(k.answers.correct, k.answers.total), counts(k.answers.correct, k.answers.total, 'marked answers')],
    ['Answers with a hint', of(k.answers.withHints, k.answers.total), counts(k.answers.withHints, k.answers.total, 'marked answers')],
    ['Memory checks passed', of(k.memoryChecks.passed, k.memoryChecks.done), `${counts(k.memoryChecks.passed, k.memoryChecks.done, 'done')}, ${k.memoryChecks.due} open now`],
    ['Explanations read by a teacher', of(k.explanations.teacherRead, k.explanations.total), counts(k.explanations.teacherRead, k.explanations.total, 'written answers')],
    ['Computer could not judge', of(k.explanations.notJudged, k.explanations.total), `${counts(k.explanations.notJudged, k.explanations.total, 'written answers')}. This is safer than guessing.`],
    ['Computer agrees with teacher', of(k.agreement.same, k.agreement.compared), counts(k.agreement.same, k.agreement.compared, 'compared')],
    ['Computer scored too high', of(k.agreement.computerHigher, k.agreement.compared), `${counts(k.agreement.computerHigher, k.agreement.compared, 'compared')}. The teacher gave a lower score.`],
    ['Computer scored too low', of(k.agreement.computerLower, k.agreement.compared), `${counts(k.agreement.computerLower, k.agreement.compared, 'compared')}. The teacher gave a higher score.`],
    ['Called strong, then forgot', of(k.memoryChecks.done - k.memoryChecks.passed, k.memoryChecks.done), `${counts(k.memoryChecks.done - k.memoryChecks.passed, k.memoryChecks.done, 'memory checks')}. A sign that "strong" came too early.`],
    ['Mix-ups teachers confirmed', of(k.misconceptions.confirmed, k.misconceptions.checked), counts(k.misconceptions.confirmed, k.misconceptions.checked, 'checked')],
    ['Reading time', k.readerMs.p50 === null ? 'No data yet' : ms(k.readerMs.p50), k.readerMs.p50 === null ? 'No written answers yet' : `middle value. 95 of 100 are under ${ms(k.readerMs.p95)}, 99 of 100 under ${ms(k.readerMs.p99)}. Backup reader used ${k.explanations.fallback} times.`],
    ['Cost of AI', k.cost.usd === null ? 'Not known' : `$${k.cost.usd}`, k.aiReadings.total ? `${k.aiReadings.total} AI readings, ${k.aiReadings.tokens.input + k.aiReadings.tokens.output} tokens. The model was too busy ${k.aiReadings.busy} times.` : 'No AI model reads answers, so it is free.'],
  ];
  const states = (Object.entries(k.states || {}) as [MasteryState, number][]).filter(([, n]) => n > 0);
  return (
    <View style={{ gap: 14 }} testID="assessment-numbers">
      <View style={styles.kpiGrid}>
        {cards.map(([label, value, hint]) => (
          <View key={label} style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>{label}</Text>
            <Text style={styles.kpiValue}>{value}</Text>
            <Text style={styles.kpiHint}>{hint}</Text>
          </View>
        ))}
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Where students are now</Text>
        <Text style={styles.cardSub}>One count for each student and skill.</Text>
        {states.length ? states.map(([s, n]) => (
          <View key={s} style={styles.tr}><Text style={styles.td}>{ADULT_STATE[s] || s}</Text><Text style={[styles.td, { textAlign: 'right' }]}>{n}</Text></View>
        )) : <Text style={[styles.message, { marginTop: 10 }]}>No results yet.</Text>}
      </View>
      <Table styles={styles} title="By skill" sub="Strong is counted out of students with enough answers to judge." head={['Skill', 'Students', 'Right answers', 'With a hint', 'Strong now']}
        rows={k.byConcept.map((x) => [x.title, String(x.learners), part(x.correct, x.answers), part(x.withHints, x.answers), part(x.strong, x.judged)])} />
      <Table styles={styles} title="By class" sub="The class the student is in now." head={['Class', 'Students', 'Right answers']}
        rows={k.byGrade.map((x) => [x.grade ? `Grade ${x.grade}` : 'Not set', String(x.learners), part(x.correct, x.answers)])} />
      <Table styles={styles} title="By kind of check" head={['Check', 'Students', 'Right answers']}
        rows={k.byPurpose.map((x) => [PURPOSE[x.purpose], String(x.learners), part(x.correct, x.answers)])} />
      <View style={styles.card}>
        <Text style={styles.cardTitle}>How to read these numbers</Text>
        <Text style={[styles.message, { marginTop: 8, lineHeight: 21 }]}>
          They count use. They do not prove that students learn better. Written answers are left out of the right answers, because only a teacher scores them.
          The teacher sees the suggestion of the computer first, which can make the two agree more often. Memory checks include only students who came back.
          With few answers, one student changes a share a lot, so read the counts next to it.
        </Text>
      </View>
    </View>
  );
}
