import React from 'react';
import { View, Text } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import type { Question } from '../types';
import { isQuestionCorrect } from '../utils/quizScoring';
import { chatMath } from '../../../../utils/chatMath';
import { plainMath } from '../../learning-paths/lesson-screen/utils/plainMath';

export const showMath = (t: string) => plainMath(chatMath(String(t ?? '')));

interface Props {
  questions: Question[];
  /** Empty when the challenge was finished earlier: then only the right answers are shown. */
  answers: (string | null)[];
  styles: any;
  colors: AppColors;
}

/** Every question of a finished challenge with the right answer (and the student's own, right after the quiz). */
export default function AnswerReview({ questions, answers, styles, colors }: Props) {
  if (!questions.length) return null;
  return (
    <View style={{ gap: 12, width: '100%', marginBottom: 16 }} testID="challenge-answer-review">
      <Text style={styles.lbTitle}>Questions and answers</Text>
      {questions.map((q, i) => {
        const given = answers[i];
        const open = q.type === 'open_ended';
        const right = given != null && isQuestionCorrect(q, given);
        const key = q.answer || q.acceptAnswers?.[0] || '';
        return (
          <View key={i} style={{ borderWidth: 1, borderColor: colors.borderColor, borderRadius: 12, padding: 12, gap: 6 }}>
            <Text style={{ color: colors.textMain, fontSize: 14, fontWeight: '600', lineHeight: 20 }}>{i + 1}. {showMath(q.question)}</Text>
            {given != null && (
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <Feather name={right ? 'check-circle' : 'x-circle'} size={14} color={right ? colors.accentGreen : colors.accentRed} />
                <Text style={{ color: colors.textMain, fontSize: 14, flex: 1 }}>Your answer: {showMath(given)}</Text>
              </View>
            )}
            {!open && !right && !!key && (
              <Text style={{ color: colors.accentGreen, fontSize: 14, fontWeight: '700' }}>Right answer: {showMath(key)}</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}
