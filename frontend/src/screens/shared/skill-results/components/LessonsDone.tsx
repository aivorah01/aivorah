// The Skill Lessons this student has finished, and the check marks before and after.
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { lessonsApi } from '../../../../features/lessons/api';
import { REASON } from '../../../../features/lessons/words';
import type { LessonHistory } from '../../../../features/lessons/types';
import { showDate } from '../../../../features/assessment/words';
import type { Ui } from '../../../../features/assessment/ui';

const pct = (v: number) => `${Math.round(v * 100)}%`;

export default function LessonsDone({ ui, learnerId, asParent }: { ui: Ui; learnerId: string; asParent: boolean }) {
  const [lessons, setLessons] = useState<LessonHistory['lessons']>([]);
  // The results above matter most, so a failure here only leaves this part out.
  useEffect(() => {
    let on = true;
    lessonsApi.history(learnerId, asParent).then((h) => { if (on) setLessons(h.lessons || []); }, () => {});
    return () => { on = false; };
  }, [learnerId, asParent]);
  if (!lessons.length) return null;
  return (
    <View style={ui.card} testID="lessons-done">
      <Text style={ui.title}>Skill Lessons finished</Text>
      {lessons.map((l) => (
        <View key={l.id} style={{ gap: 2 }}>
          <Text style={ui.text}>{l.concept}: {l.lesson}</Text>
          <Text style={ui.muted}>
            {showDate(l.completedAt)}, given for {REASON[l.reason] || 'practice'}. {l.practice.alone} of {l.practice.total} practice questions done alone.
            {l.before !== null && l.after !== null ? ` Check marks before ${pct(l.before)}, after ${pct(l.after)}.` : ''}
          </Text>
        </View>
      ))}
    </View>
  );
}
