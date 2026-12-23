// One lesson, one step at a time.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { Btn, type Ui } from '../../../../features/assessment/ui';
import { lessonsApi } from '../../../../features/lessons/api';
import type { LessonDone, LessonSession, LessonStep } from '../../../../features/lessons/types';
import Picture from './Picture';
import PracticeBox from './PracticeBox';

export default function LessonRunner({ ui, colors, session, onStep, onDone }: { ui: Ui; colors: AppColors; session: LessonSession; onStep: () => void; onDone: (d: LessonDone) => void }) {
  const [steps, setSteps] = useState(session.steps);
  // Comes back at the first question that is still open, or at the start.
  const [index, setIndex] = useState(() => {
    if (!session.steps.some((s) => s.type === 'practice' && (s.outcome || s.wrong || s.hints.length))) return 0;
    const open = session.steps.findIndex((s) => s.type === 'practice' && !s.outcome);
    return open === -1 ? session.steps.length - 1 : open;
  });
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState('');

  const step = steps[index];
  const last = index === steps.length - 1;
  const go = (to: number) => { setIndex(to); setError(''); onStep(); };
  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    setError('');
    try { onDone(await lessonsApi.complete(session.id)); } catch (err: any) { setError(err?.message || 'Could not finish the lesson.'); setFinishing(false); }
  };
  const blocked = step.type === 'practice' && !step.outcome;

  return (
    <View style={{ gap: 16 }} testID="lesson">
      <View style={{ gap: 8 }}>
        <Text style={ui.muted} testID="lesson-progress">Step {index + 1} of {steps.length}</Text>
        <View style={ui.track} accessibilityRole="progressbar" accessibilityLabel="Lesson progress" accessibilityValue={{ min: 0, max: steps.length, now: index + 1 }}>
          <View style={[ui.fill, { width: `${Math.round(((index + 1) / steps.length) * 100)}%`, backgroundColor: colors.primary }]} />
        </View>
      </View>
      <View style={ui.card}>
        {index === 0 && <Text style={ui.muted}>{session.lesson.goal}</Text>}
        {step.type === 'practice'
          ? <PracticeBox key={step.id} ui={ui} colors={colors} sessionId={session.id} practice={step} onChange={(p) => setSteps((all) => all.map((s): LessonStep => (s.type === 'practice' && s.id === p.id ? { ...p, type: 'practice' } : s)))} />
          : <StepText ui={ui} colors={colors} step={step} />}
        {!!error && <Text style={ui.error} accessibilityRole="alert">{error}</Text>}
        <View style={[ui.row, { justifyContent: 'space-between' }]}>
          {index > 0 ? <Btn ui={ui} colors={colors} label="Back" onPress={() => go(index - 1)} disabled={finishing} testID="lesson-back" /> : <View />}
          {!blocked && <Btn ui={ui} colors={colors} main label={last ? 'Finish lesson' : 'Next'} onPress={last ? finish : () => go(index + 1)} busy={finishing} testID="lesson-next" />}
        </View>
      </View>
    </View>
  );
}

function StepText({ ui, colors, step }: { ui: Ui; colors: AppColors; step: Exclude<LessonStep, { type: 'practice' }> }) {
  const big = [ui.text, { fontSize: 18, lineHeight: 27 }];
  if (step.type === 'say') return <Text style={big}>{step.text}</Text>;
  if (step.type === 'see') return <><Text style={big}>{step.text}</Text><Picture visual={step.visual} colors={colors} /></>;
  return (
    <View style={{ gap: 10 }}>
      <Text style={ui.muted}>Watch how it is done</Text>
      <Text style={[ui.title, { fontSize: 21, lineHeight: 30 }]}>{step.question}</Text>
      {step.lines.map((l, i) => <Text key={i} style={big}>{i + 1}. {l}</Text>)}
      <View style={ui.note}><Text style={[ui.text, { fontWeight: '700' }]}>Answer: {step.answer}</Text></View>
    </View>
  );
}
