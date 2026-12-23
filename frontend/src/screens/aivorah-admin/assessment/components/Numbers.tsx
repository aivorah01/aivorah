// Every share is shown with its counts ("12 of 40"), so a small sample is never mistaken for a trend.
import React from 'react';
import { Text, View } from 'react-native';
import { ADULT_STATE } from '../../../../features/assessment/words';
import type { Kpis, MasteryState } from '../../../../features/assessment/types';
import type { CaStyles } from '../../current-affairs/styles';

const of = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : 'No data yet');
const counts = (part: number, whole: number, what: string) => `${part} of ${whole} ${what}`;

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
    ['Mix-ups teachers confirmed', of(k.misconceptions.confirmed, k.misconceptions.checked), counts(k.misconceptions.confirmed, k.misconceptions.checked, 'checked')],
    ['Reading time', ms(k.readerMs.p50), `middle value. 95 of 100 are under ${ms(k.readerMs.p95)}. Backup reader used ${k.explanations.fallback} times.`],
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
    </View>
  );
}
