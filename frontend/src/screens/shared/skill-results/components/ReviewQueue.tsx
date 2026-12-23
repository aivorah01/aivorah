// Written explanations waiting for a teacher. Only the teacher's score counts towards a result.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { Btn, type Ui } from '../../../../features/assessment/ui';
import { showDate } from '../../../../features/assessment/words';
import type { Review, ReviewScore } from '../../../../features/assessment/types';

const SCORES: { value: ReviewScore; label: string }[] = [
  { value: 1, label: 'Clearly explained' }, { value: 0.5, label: 'Partly explained' }, { value: 0, label: 'Not shown yet' }, { value: null, label: 'Cannot tell' },
];
type Save = (id: string, score: ReviewScore, confirmed: boolean | null) => Promise<void>;

export default function ReviewQueue({ ui, colors, reviews, onSave }: { ui: Ui; colors: AppColors; reviews: Review[]; onSave: Save }) {
  if (!reviews.length) {
    return (
      <View style={ui.center} testID="reviews-empty">
        <Text style={ui.title}>All read</Text>
        <Text style={[ui.muted, { textAlign: 'center' }]}>Written answers from your students will appear here.</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 16 }}>
      <Text style={ui.muted}>Your score is the one that counts. The computer’s reading is only a suggestion and can be wrong.</Text>
      {reviews.map((r) => <ReviewCard key={r.id} ui={ui} colors={colors} review={r} onSave={onSave} />)}
    </View>
  );
}

function ReviewCard({ ui, colors, review: r, onSave }: { ui: Ui; colors: AppColors; review: Review; onSave: Save }) {
  const [score, setScore] = useState<ReviewScore | undefined>(undefined);
  const [confirmed, setConfirmed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mix = r.suggestion?.misconception;
  const suggested = SCORES.find((s) => s.value !== null && s.value === r.suggestion?.score);
  const save = async () => {
    if (score === undefined || busy) return;
    setBusy(true);
    setError('');
    try { await onSave(r.id, score, confirmed); } catch (err: any) { setError(err?.message || 'Could not save.'); setBusy(false); }
  };
  return (
    <View style={ui.card} testID={`review-${r.id}`}>
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Text style={ui.title}>{r.learner.name}</Text>
        <Text style={ui.muted}>{r.concept}, {showDate(r.answeredAt)}</Text>
      </View>
      <Text style={ui.muted}>{r.question}</Text>
      <View style={ui.note}>
        <Text style={ui.text}>{r.answer}</Text>
        {!!r.followUpAnswer && <Text style={ui.text}>After a second question: {r.followUpAnswer}</Text>}
        {r.prompted && !r.followUpAnswer && <Text style={ui.muted}>The student used a hint first.</Text>}
      </View>
      <Text style={ui.muted}>A good answer: {r.solution}</Text>
      <Text style={ui.muted}>Computer’s suggestion: {suggested ? suggested.label.toLowerCase() : 'none, it could not judge this answer'}</Text>
      <View style={ui.row}>
        {SCORES.map((s) => <Btn key={String(s.value)} ui={ui} colors={colors} label={s.label} selected={score === s.value} onPress={() => setScore(s.value)} disabled={busy} testID={`score-${r.id}-${s.value}`} />)}
      </View>
      {mix && (
        <View style={{ gap: 8 }}>
          <Text style={ui.text}>Do you see this mix-up here: {mix.title}?</Text>
          <View style={ui.row}>
            <Btn ui={ui} colors={colors} label="Yes" selected={confirmed === true} onPress={() => setConfirmed(confirmed === true ? null : true)} disabled={busy} testID={`mix-yes-${r.id}`} />
            <Btn ui={ui} colors={colors} label="No" selected={confirmed === false} onPress={() => setConfirmed(confirmed === false ? null : false)} disabled={busy} testID={`mix-no-${r.id}`} />
          </View>
        </View>
      )}
      {!!error && <Text style={ui.error} accessibilityRole="alert">{error}</Text>}
      <View style={ui.row}><Btn ui={ui} colors={colors} main label="Save" onPress={save} disabled={score === undefined} busy={busy} testID={`save-${r.id}`} /></View>
    </View>
  );
}
