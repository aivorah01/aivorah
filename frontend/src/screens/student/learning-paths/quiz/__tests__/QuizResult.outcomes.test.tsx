import React from 'react';
import { render, screen } from '@testing-library/react-native';
import QuizResult from '../components/QuizResult';
import { makeStyles } from '../styles';

jest.mock('../../../../../components/common/ScreenLayout', () => ({ children }: any) => children);
jest.mock('../../../../../components/common/Header', () => () => null);
jest.mock('../../../../../components/common/Confetti', () => () => null);
jest.mock('../../../../../components/common/TrophyIcon', () => () => null);
jest.mock('../../../../../hooks/useResponsive', () => ({ useResponsive: () => ({ isMobile: false }) }));

const colors: any = {
  accentYellow: '#BAA467', accentGreen: '#4A9E70', textMain: '#000', textMuted: '#555', textDim: '#999',
  cardDark: '#fff', bgDark: '#eee', borderColor: '#ddd',
};

function renderResult(score: number, extra: any = {}) {
  const results = Array.from({ length: 5 }, (_, i) => ({
    question: `Q${i + 1}`, studentAnswer: 'a', correctAnswer: i < score ? 'a' : 'b', isCorrect: i < score,
  }));
  return render(
    <QuizResult
      topic="The Wit that Won Hearts" score={score} questions={results} perQuestionResults={results}
      resultExplanations={{}} explanationsRef={{ current: {} }} attemptNumber={1} quizStartTime={Date.now()}
      colors={colors} isDark={false} styles={makeStyles(colors, false)}
      onRetry={jest.fn()} onBack={jest.fn()} onMenuPress={jest.fn()}
      {...extra}
    />,
  );
}

describe('QuizResult: how each question was answered', () => {
  const base = { type: 'mcq', options: ['4', '5', '6'], correctAnswer: '5', question: '2 + 3 = ?', hint: 'Count on from 3.' };
  test('counts right alone, right with help and wrong, and marks the picked choices', async () => {
    const perQuestionResults = [
      { ...base, isCorrect: true, studentAnswer: '5', firstAnswer: '5', attempts: 1, hintShown: false },
      { ...base, isCorrect: true, studentAnswer: '5', firstAnswer: '5', attempts: 1, hintShown: true },
      { ...base, isCorrect: false, studentAnswer: '6', firstAnswer: '4', attempts: 2, hintShown: true },
    ];
    await renderResult(2, { questions: perQuestionResults, perQuestionResults });
    ['Right on your own: 1', 'Right with help: 1', 'To go over again: 1'].forEach((l) => expect(screen.getByLabelText(l)).toBeTruthy());
    expect(screen.queryByTestId('count-rightUnknown')).toBeNull();
    expect(screen.getByText('On your own.')).toBeTruthy();
    expect(screen.getByText('Right with a hint. Hint: Count on from 3.')).toBeTruthy();
    expect(screen.getByText('4  (You picked first)')).toBeTruthy();
    expect(screen.getByText('6  (You picked second)')).toBeTruthy();
    expect(screen.getByText('5  (Right answer)')).toBeTruthy();
  });
  test('an old test without tries and hints does not claim to know how', async () => {
    await renderResult(3);
    expect(screen.getByLabelText('Right: 3')).toBeTruthy();
    expect(screen.getByLabelText('Right on your own: 0')).toBeTruthy();
    expect(screen.queryByTestId('right-how')).toBeNull();
  });
});
