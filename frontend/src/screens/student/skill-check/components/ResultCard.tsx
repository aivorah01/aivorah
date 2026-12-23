import React from 'react';
import { Text, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { Btn, Parts, Pill, type Ui } from '../../../../features/assessment/ui';
import { DIMENSION, LEARNER_STATE, showDate, stateColor } from '../../../../features/assessment/words';
import type { CheckResult } from '../../../../features/assessment/types';

function whatNext({ mastery, next }: CheckResult): string {
  switch (mastery.state) {
    case 'retained_mastery': return 'You still remember this skill. Great work!';
    case 'provisional_mastery': return `You are strong in this skill today. Come back on ${showDate(next.at)} for a short memory check.`;
    case 'retention_not_confirmed': return 'Some of this has slipped, and that happens to everyone. One more check will help you get it back.';
    case 'developing': return mastery.below.length
      ? `Keep growing. Practise this part next: ${mastery.below.map((d) => DIMENSION[d].label.toLowerCase()).join(', ')}.`
      : 'You are close. Do one more check to get stronger.';
    default: return 'Good start! We need a few more answers to know this skill well. Do one more check when you are ready.';
  }
}

export default function ResultCard({ ui, colors, result, starting, error, onNext, onBack, onLessons }: {
  ui: Ui; colors: AppColors; result: CheckResult; starting: boolean; error: string; onNext: () => void; onBack: () => void; onLessons: () => void;
}) {
  const { marks, mastery, next } = result;
  const canGoOn = next.code === 'next_check' || next.code === 'first_check';
  return (
    <View style={{ gap: 16 }} testID="check-result">
      <View style={ui.card}>
        <Pill ui={ui} label={LEARNER_STATE[mastery.state]} color={stateColor(mastery.state, colors)} />
        <Text style={[ui.title, { fontSize: 24 }]}>You got {marks.correct} of {marks.total} right</Text>
        <Text style={ui.text}>{whatNext(result)}</Text>
        {!!error && <Text style={ui.error} accessibilityRole="alert">{error}</Text>}
        <View style={ui.row}>
          <Btn ui={ui} colors={colors} main label="See my next lesson" icon="lightbulb" onPress={onLessons} disabled={starting} testID="result-lessons" />
          <Btn ui={ui} colors={colors} label="Back to my skills" onPress={onBack} disabled={starting} testID="result-back" />
          {canGoOn && <Btn ui={ui} colors={colors} label="Do one more check" onPress={onNext} busy={starting} testID="result-next" />}
        </View>
      </View>
      <View style={ui.card}>
        <Text style={ui.title}>What your answers show</Text>
        <Parts ui={ui} colors={colors} mastery={mastery} />
        {mastery.scores.reasoning === null && <Text style={ui.muted}>Explaining fills in after more explaining questions.</Text>}
      </View>
    </View>
  );
}
