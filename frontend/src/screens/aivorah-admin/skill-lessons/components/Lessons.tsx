import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { lessonsAdminApi } from '../../../../features/lessons/api';
import { KIND } from '../../../../features/lessons/words';
import type { ContentOverview, FullLesson, FullStep, Review } from '../../../../features/lessons/types';
import Picture from '../../../student/skill-lessons/components/Picture';
import type { CaStyles } from '../../current-affairs/styles';
import { Button, Segment } from '../../current-affairs/components/ui';
import { useSave } from '../useSave';

const STATUS: { value: Review; label: string }[] = [{ value: 'in_review', label: 'To check' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: 'retired', label: 'Retired' }];
const ORDER = Object.keys(KIND);

export default function Lessons({ styles, colors, data, onChanged }: { styles: CaStyles; colors: AppColors; data: ContentOverview; onChanged: () => Promise<void> }) {
  const [concept, setConcept] = useState(data.content.concepts[0]?.id || '');
  const [status, setStatus] = useState<Review>('in_review');
  const [open, setOpen] = useState<string | null>(null);
  const { busy, error, save } = useSave(onChanged);

  const mine = data.lessons.filter((l) => l.conceptId === concept);
  const shown = mine.filter((l) => l.reviewStatus === status).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.version - a.version);
  const decide = (l: FullLesson, to: Exclude<Review, 'in_review'>) => save(() => lessonsAdminApi.reviewLessons([{ id: l.id, version: l.version }], to));

  return (
    <View style={{ gap: 14 }}>
      <Text style={styles.message}>Students only see approved lessons. These starter lessons were written for this feature and are not from a textbook, so a maths teacher should read each one first.</Text>
      <Segment styles={styles} testID="lesson-concept" value={concept} onChange={(v) => { setConcept(v); setOpen(null); }}
        options={data.content.concepts.map((c) => ({ value: c.id, label: `${c.title} (${data.lessons.filter((l) => l.conceptId === c.id && l.reviewStatus === 'approved').length} approved)` }))} />
      <Segment styles={styles} testID="lesson-status" value={status} onChange={setStatus} options={STATUS.map((s) => ({ value: s.value, label: `${s.label} (${mine.filter((l) => l.reviewStatus === s.value).length})` }))} />
      {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
      {!shown.length && <Text style={styles.message}>No lessons here.</Text>}
      {shown.map((l) => {
        const key = `${l.id}@${l.version}`;
        const on = open === key;
        return (
          <View key={key} style={[styles.card, { gap: 10 }]} testID={`lesson-${l.id}`}>
            <TouchableOpacity onPress={() => setOpen(on ? null : key)} accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={`${l.title}, ${on ? 'close' : 'read'}`} testID={`read-${l.id}`}>
              <Text style={styles.cardTitle}>{l.title}</Text>
              <Text style={styles.cardSub}>{KIND[l.kind]}. {l.goal}</Text>
              <Text style={[styles.listMeta, { marginTop: 4 }]}>{l.steps.length} steps, {l.steps.filter((s) => s.type === 'practice').length} practice questions, version {l.version}. {on ? 'Tap to close' : 'Tap to read'}</Text>
            </TouchableOpacity>
            {on && (
              <>
                {l.steps.map((s, i) => <View key={i} style={styles.listRow}><Text style={styles.listMeta}>Step {i + 1}</Text><Step styles={styles} colors={colors} step={s} /></View>)}
                <Text style={styles.listMeta}>Source: {l.provenance}</Text>
                <View style={styles.row}>
                  {status !== 'approved' && <Button styles={styles} kind="primary" icon="check" label="Approve" disabled={busy} onPress={() => decide(l, 'approved')} testID={`approve-${l.id}`} />}
                  {status === 'in_review' && <Button styles={styles} kind="danger" icon="x" label="Reject" disabled={busy} onPress={() => decide(l, 'rejected')} />}
                  {status === 'approved' && <Button styles={styles} kind="danger" icon="archive" label="Stop using" disabled={busy} onPress={() => decide(l, 'retired')} testID={`retire-${l.id}`} />}
                </View>
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}

function Step({ styles, colors, step: s }: { styles: CaStyles; colors: AppColors; step: FullStep }) {
  if (s.type === 'say') return <Text style={styles.td}>{s.text}</Text>;
  if (s.type === 'see') return <View><Text style={styles.td}>{s.text}</Text><Picture visual={s.visual} colors={colors} /></View>;
  if (s.type === 'example') return <View style={{ gap: 3 }}><Text style={styles.listTitle}>{s.question}</Text>{s.lines.map((x, i) => <Text key={i} style={styles.message}>{x}</Text>)}<Text style={styles.message}>Answer: {s.answer}</Text></View>;
  return (
    <View style={{ gap: 3 }}>
      <Text style={styles.listTitle}>{s.prompt}</Text>
      {!!s.options && <Text style={styles.message}>Choices: {s.options.map((o) => o.text).join('  |  ')}</Text>}
      <Text style={styles.message}>Answer: {s.options?.find((o) => o.id === s.answer)?.text || s.answer}</Text>
      {s.hints.map((h, i) => <Text key={i} style={styles.message}>Hint {i + 1}: {h}</Text>)}
      <Text style={styles.message}>Shown after answering: {s.solution}</Text>
    </View>
  );
}
