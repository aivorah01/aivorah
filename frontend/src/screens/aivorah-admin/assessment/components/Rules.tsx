// Read-only: the settings the results are worked out from. They change in code, with a new version.
import React from 'react';
import { Text, View } from 'react-native';
import { DIMENSION, DIMENSIONS } from '../../../../features/assessment/words';
import type { Library } from '../../../../features/assessment/types';
import type { CaStyles } from '../../current-affairs/styles';

const pct = (v: number) => `${Math.round(v * 100)}%`;

export default function Rules({ styles, library }: { styles: CaStyles; library: Library }) {
  const { masteryConfig: m, misconceptions, rubrics, content, blueprints } = library;
  const conceptTitle = (slug: string) => content.concepts.find((c: any) => c.slug === slug)?.title || slug;
  return (
    <View style={{ gap: 14 }} testID="assessment-rules">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>When a skill counts as strong</Text>
        <Text style={styles.notes}>Starting values from the brief, not proven standards. A curriculum expert should confirm them.</Text>
        <View style={styles.thRow}><Text style={styles.th}>Part</Text><Text style={styles.th}>Share of the score</Text><Text style={styles.th}>At least</Text></View>
        {DIMENSIONS.map((d) => (
          <View key={d} style={styles.tr}><Text style={styles.td}>{DIMENSION[d].label}</Text><Text style={styles.td}>{pct(m.weights[d])}</Text><Text style={styles.td}>{pct(m.floors[d])}</Text></View>
        ))}
        <Text style={[styles.message, { marginTop: 12, lineHeight: 21 }]}>
          The total must reach {pct(m.masteryScore)}. It needs {m.sufficiency.distinctItems} different questions over {m.sufficiency.sessions} checks, {m.sufficiency.independentItems} of them without a hint.
          The memory check opens after {m.retention.delayDays} days and needs {pct(m.retention.passScore)}. A question can come back after {m.repeatItemAfterDays} days.
        </Text>
        <Text style={[styles.listMeta, { marginTop: 8 }]}>{m.version}, {blueprints.version}, content {content.version}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Mix-ups the engine looks for</Text>
        <Text style={styles.cardSub}>Always shown to teachers as a possibility, never to the student as a label.</Text>
        {misconceptions.misconceptions.map((x: any) => (
          <View key={x.id} style={styles.listRow}>
            <Text style={styles.listTitle}>{x.title}</Text>
            <Text style={styles.message}>{x.indicator}</Text>
            <Text style={styles.listMeta}>Asks: {x.followUp}</Text>
          </View>
        ))}
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>What a good explanation shows</Text>
        {Object.entries<any>(rubrics.rubrics).map(([slug, r]) => (
          <View key={slug} style={styles.listRow}>
            <Text style={styles.listTitle}>{conceptTitle(slug)}</Text>
            <Text style={styles.message}>{r.conceptual_understanding} {r.explanation_reasoning} {r.application}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
