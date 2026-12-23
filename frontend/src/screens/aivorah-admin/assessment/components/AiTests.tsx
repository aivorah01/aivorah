// Read-only: how the readers of written answers and the mastery rules did on made-up cases.
// New results come from `npm run benchmark -- --save` in backend/assessment-service.
import React from 'react';
import { Text, View } from 'react-native';
import type { Benchmark, BenchmarkRun, Share } from '../../../../features/assessment/types';
import type { CaStyles } from '../../current-affairs/styles';
import Table from './Table';

const share = (s: Share | null) => (s && s.outOf ? `${Math.round((s.count / s.outOf) * 100)}% (${s.count} of ${s.outOf})` : 'Not measured');
const time = (v: number | null | undefined) => (v === null || v === undefined ? 'Not measured' : v < 1000 ? `${v < 1 ? 'under 1' : Math.round(v)} ms` : `${(v / 1000).toFixed(1)} s`);
const nameOf = (model: string) => (model.startsWith('rules') ? 'Plain code, no AI' : model.replace(/^\w+:/, ''));
const plainId = (id: string) => (id === 'none' ? 'No mix-up' : id.replace(/^mis\./, '').replace(/[._]/g, ' '));

const LINES: [string, (r: BenchmarkRun) => string][] = [
  ['Tested on', (r) => r.ranOn],
  ['Sentences read', (r) => `${r.cases - r.notAnswered} of ${r.cases}`],
  ['Right about the mix-up (accuracy)', (r) => share(r.accuracy)],
  ['Right when it named one (precision)', (r) => share(r.misconceptions.precision)],
  ['Mix-ups it found (recall)', (r) => share(r.misconceptions.recall)],
  ['Both together (F1, best is 1)', (r) => (r.misconceptions.f1 === null ? 'Not measured' : r.misconceptions.f1.toFixed(2))],
  ['Said "cannot tell"', (r) => share(r.abstention.abstained)],
  ['Judged when it should not', (r) => share(r.abstention.judgedWhenItShouldNot)],
  ['Said "cannot tell" when it could judge', (r) => share(r.abstention.abstainedWhenItCouldJudge)],
  ['Time: middle', (r) => time(r.latencyMs?.p50)],
  ['Time: 95 of 100 are faster than', (r) => time(r.latencyMs?.p95)],
  ['Time: 99 of 100 are faster than', (r) => time(r.latencyMs?.p99)],
  ['Tokens in / out', (r) => (r.tokens ? `${r.tokens.input} / ${r.tokens.output}` : 'None')],
  ['Cost', (r) => (r.costUsd === null ? 'Not known' : r.costUsd ? `$${r.costUsd}` : 'Free')],
];

export default function AiTests({ styles, data }: { styles: CaStyles; data: Benchmark }) {
  const { runs, mastery: m, gate, reader } = data;
  // The same model can be there twice; a number keeps the columns apart.
  const heads = runs.map((r, i) => {
    const same = runs.filter((x) => x.model === r.model);
    return same.length > 1 ? `${nameOf(r.model)}, run ${runs.slice(0, i + 1).filter((x) => x.model === r.model).length}` : nameOf(r.model);
  });
  const checks = m.afterChecks;
  return (
    <View style={{ gap: 14 }} testID="ai-tests">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Who reads written answers today</Text>
        <Text style={[styles.message, { marginTop: 8, lineHeight: 21 }]} testID="ai-reader">
          {reader.map(nameOf).join(' and ')}. {gate.approved.length ? `Approved AI models: ${gate.approved.map((a) => nameOf(a.model)).join(', ')}.` : 'No AI model is approved, so none can read a student\'s answer.'}
          {' '}Only the score of a teacher counts.
        </Text>
        <Text style={[styles.notes, { marginTop: 8 }]}>These tests use made-up sentences and made-up students. Good results here do not prove that it works with real children.</Text>
      </View>
      <Table styles={styles} testID="ai-compare" title="Readers compared on the same sentences" sub={data.provenance}
        head={['', ...heads]} rows={LINES.map(([label, get]) => [label, ...runs.map(get)])} />
      {runs.map((r, i) => (
        <View key={heads[i]} style={styles.card} testID={`ai-run-${i}`}>
          <Text style={styles.cardTitle}>Right and wrong: {heads[i]}</Text>
          <Text style={[styles.message, { marginTop: 8, lineHeight: 21 }]}>
            It found {r.outcomes.found} mix-ups, missed {r.outcomes.missed}, named a different one {r.outcomes.namedAnother} times and saw one that was not there {r.outcomes.falseAlarm} times. It was right that there was none {r.outcomes.rightlyNone} times.
          </Text>
          {r.confusion ? Object.entries(r.confusion).map(([expected, found]) => (
            <View key={expected} style={styles.tr}>
              <Text style={styles.td}>{plainId(expected)}</Text>
              <Text style={styles.td}>{Object.entries(found).map(([id, n]) => `${id === expected ? 'right' : `read as ${plainId(id).toLowerCase()}`}: ${n}`).join(', ')}</Text>
            </View>
          )) : <Text style={[styles.listMeta, { marginTop: 8 }]}>The split for each mix-up was not saved in this test.</Text>}
          {!!r.note && <Text style={[styles.listMeta, { marginTop: 8 }]}>{r.note}</Text>}
        </View>
      ))}
      <Table styles={styles} testID="ai-mastery" title="How often the rules get a student wrong" sub={m.note}
        head={['', ...checks.map((c) => `After ${c.checks} checks`)]}
        rows={[
          ['Called strong, but is not (false mastery)', ...checks.map((c) => share(c.falseMastery))],
          ['Called not yet, but is strong (false failure)', ...checks.map((c) => share(c.falseFailure))],
          ['Not enough answers to judge', ...checks.map((c) => share(c.notEnoughEvidence))],
          ...checks[0].kinds.map((k, n) => [`${k.title}: called strong`, ...checks.map((c) => share({ count: c.kinds[n].strong, outOf: c.kinds[n].students, rate: null }))]),
        ]} />
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Memory check, a week later</Text>
        <Text style={[styles.message, { marginTop: 8, lineHeight: 21 }]}>
          Still knows it, but failed: {share(m.memoryCheck.stillKnowsButFailed)}. Forgot it, but passed: {share(m.memoryCheck.forgotButPassed)}.
        </Text>
        <Text style={[styles.listMeta, { marginTop: 8 }]}>{data.benchmark}, {m.config}</Text>
      </View>
    </View>
  );
}
