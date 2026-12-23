import React from 'react';
import { Text, View } from 'react-native';
import { REASON } from '../../../../features/lessons/words';
import type { LessonKpis } from '../../../../features/lessons/types';
import type { CaStyles } from '../../current-affairs/styles';

const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : 'None yet');

export default function LessonNumbers({ styles, kpis: k }: { styles: CaStyles; kpis: LessonKpis }) {
  const points = k.gain.average === null ? null : Math.round(k.gain.average * 100);
  const cards = [
    { label: 'Lessons finished', value: String(k.lessons.completed), hint: `${k.lessons.started} started by ${k.learners} student${k.learners === 1 ? '' : 's'}` },
    { label: 'Practice done alone', value: share(k.practice.alone, k.practice.total), hint: `${k.practice.alone} of ${k.practice.total}. ${k.practice.withHelp} needed help, ${k.practice.shown} were shown the answer` },
    { label: 'Change in check marks', value: points === null ? 'None yet' : `${points > 0 ? '+' : ''}${points} points`, hint: `Average of ${k.gain.compared} lessons with a check before and after. ${k.gain.better} went up` },
    { label: 'Better after a mix-up lesson', value: share(k.mixUps.better, k.mixUps.compared), hint: `${k.mixUps.better} of ${k.mixUps.compared}` },
    { label: 'Followed by a check', value: share(k.checkedAfter, k.lessons.completed), hint: `${k.checkedAfter} of ${k.lessons.completed} finished lessons` },
  ];
  const reasons = Object.entries(k.reasons).sort((a, b) => b[1] - a[1]);
  return (
    <View style={{ gap: 14 }} testID="lesson-numbers">
      <Text style={styles.message}>Marks can go up for many reasons, so these numbers do not prove that a lesson caused the change.</Text>
      <View style={styles.kpiGrid}>
        {cards.map((c) => <View key={c.label} style={styles.kpiCard}><Text style={styles.kpiLabel}>{c.label}</Text><Text style={styles.kpiValue}>{c.value}</Text><Text style={styles.kpiHint}>{c.hint}</Text></View>)}
      </View>
      {!!reasons.length && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Why lessons were given</Text>
          {reasons.map(([r, n]) => <View key={r} style={styles.tr}><Text style={styles.td}>{REASON[r] || r}</Text><Text style={styles.td}>{n}</Text></View>)}
        </View>
      )}
    </View>
  );
}
