import React, { useCallback, useState } from 'react';
import { View, Text } from 'react-native';
import QuestionEditor from './QuestionEditor';
import { Button, LoadState, Segment } from './ui';
import { getQuiz, listQuizWeeks } from '../services/currentAffairsAdminService';
import { useLoad } from '../hooks/useLoad';
import type { CaAgeGroup, QuizQuestion } from '../types';
import type { CaStyles } from '../styles';

const AGE_OPTIONS: { value: CaAgeGroup; label: string }[] = [
  { value: '7-12', label: '7–12' },
  { value: '13-15', label: '13–15' },
];

/** YYYY-MM-DD plus n days. */
export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The week's question bank of one age group: one question per story, published
 * automatically every Sunday; each student plays 10 of them. Every question is
 * editable and can be taken down.
 */
export default function QuizPanel({ styles, accent }: { styles: CaStyles; accent: string }) {
  const [ageGroup, setAgeGroup] = useState<CaAgeGroup>('7-12');
  const [week, setWeek] = useState<string | null>(null);
  const weeks = useLoad(listQuizWeeks, 'Could not load quiz weeks');
  const weekStart = week || weeks.data?.currentWeek || null;
  const fetchQuiz = useCallback(() => (weekStart ? getQuiz(weekStart, ageGroup) : Promise.resolve([] as QuizQuestion[])), [weekStart, ageGroup]);
  const quiz = useLoad(fetchQuiz, 'Could not load the quiz');
  const questions = quiz.data || [];
  const live = questions.filter((q) => q.status === 'published').length;

  function replace(saved: QuizQuestion) {
    const exists = questions.some((q) => q.id === saved.id);
    quiz.setData(exists ? questions.map((q) => (q.id === saved.id ? saved : q)) : [...questions, saved]);
    weeks.reload();
  }

  if (!weekStart) return <LoadState styles={styles} loading={weeks.loading} error={weeks.error} onRetry={weeks.reload} color={accent} />;

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.toolbar}>
        <Segment styles={styles} testID="ca-quiz-age" options={AGE_OPTIONS} value={ageGroup} onChange={setAgeGroup} />
        <Button styles={styles} label="Previous week" icon="chevron-left" onPress={() => setWeek(shiftDate(weekStart, -7))} testID="ca-quiz-prev" />
        <Text style={styles.listTitle} testID="ca-quiz-week">Week of {weekStart}{weekStart === weeks.data?.currentWeek ? ' (this week)' : ''}</Text>
        <Button styles={styles} label="Next week" icon="chevron-right" onPress={() => setWeek(shiftDate(weekStart, 7))} testID="ca-quiz-next" />
      </View>

      <View style={[styles.card, styles.row]}>
        <Text style={[styles.message, { flex: 1, minWidth: 220 }]} testID="ca-quiz-summary">
          {questions.length
            ? `${live} live question${live === 1 ? '' : 's'} (one per story of the week before)${questions.length > live ? ` · ${questions.length - live} taken down` : ''} · each student gets ${Math.min(10, live)} of them, in their own mix`
            : 'No questions for this week yet. They are written automatically every Sunday, one per story of the week before; you can also add one below.'}
        </Text>
      </View>

      <LoadState styles={styles} loading={quiz.loading && !quiz.data} error={quiz.error} onRetry={quiz.reload} color={accent} />
      {questions.map((q, i) => (
        <QuestionEditor key={q.id} question={q} number={i + 1} weekStart={weekStart} ageGroup={ageGroup} styles={styles} accent={accent} onSaved={replace} />
      ))}
      <QuestionEditor key={`new-${weekStart}-${ageGroup}`} question={null} number={questions.length + 1} weekStart={weekStart} ageGroup={ageGroup} styles={styles} accent={accent} onSaved={replace} />
    </View>
  );
}
