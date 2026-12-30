import React from 'react';
import { View, Text, Modal, ScrollView } from 'react-native';
import ActivityIndicator from '../../../../components/common/AivorahLoader';
import type { AppColors } from '../../../../theme';
import type { Challenge, Question } from '../types';
import QuizHeader from './QuizHeader';
import QuizQuestions from './QuizQuestions';
import QuizResult from './QuizResult';
import AnswerReview from './AnswerReview';

interface Props {
  visible: boolean;
  activeChallenge: Challenge | null;
  questions: Question[];
  answers: (string | null)[];
  setAnswers: React.Dispatch<React.SetStateAction<(string | null)[]>>;
  quizLoading: boolean;
  quizSubmitting: boolean;
  quizResult: { score: number; xpAwarded: number } | null;
  timeLeft: number | null;
  allAnswered: boolean;
  leaderboard: any[];
  leaderLoading: boolean;
  studentId: string | undefined;
  grade: string;
  /** A finished challenge opened again to read its answers. */
  reviewing?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  styles: any;
  colors: AppColors;
}

export default function QuizModal({
  visible, activeChallenge, questions, answers, setAnswers,
  quizLoading, quizSubmitting, quizResult, timeLeft, allAnswered,
  leaderboard, leaderLoading, studentId, grade, reviewing,
  onSubmit, onClose, styles, colors,
}: Props) {
  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.quizOverlay}>
        <View style={styles.quizSheet}>
          <QuizHeader
            activeChallenge={activeChallenge}
            questionCount={questions.length}
            timeLeft={timeLeft}
            hasResult={!!quizResult || !!reviewing}
            onClose={onClose}
            colors={colors}
          />

          {quizLoading ? (
            <View style={styles.quizLoading}>
              <ActivityIndicator size="large" color={colors.accentYellow} />
              <Text style={styles.quizLoadingText}>Loading questions...</Text>
            </View>
          ) : reviewing ? (
            <ScrollView contentContainerStyle={{ padding: 16 }}>
              {questions.length
                ? <AnswerReview questions={questions} answers={[]} styles={styles} colors={colors} />
                : <Text style={{ color: colors.textMuted, fontSize: 14, textAlign: 'center' }}>The questions of this challenge were made for you on that day and are not kept.</Text>}
            </ScrollView>
          ) : quizResult ? (
            <QuizResult
              quizResult={quizResult}
              leaderboard={leaderboard}
              leaderLoading={leaderLoading}
              studentId={studentId}
              grade={grade}
              questions={questions}
              answers={answers}
              onDone={onClose}
              styles={styles}
              colors={colors}
            />
          ) : (
            <QuizQuestions
              questions={questions}
              answers={answers}
              setAnswers={setAnswers}
              allAnswered={allAnswered}
              quizSubmitting={quizSubmitting}
              onSubmit={onSubmit}
              styles={styles}
              colors={colors}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}
