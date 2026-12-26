import React from 'react';
import { render, screen } from '@testing-library/react-native';
import AIWeeklyInsightCard from '../../components/AIWeeklyInsightCard';

const child: any = { id: 'c1', name: 'Kabir', currentStreak: 5, assignmentsDone: 0, studyTimeMinutes: 0 };
const base: any = { child, weeklyProgressPct: 0, insightTopic: '', isMobile: false, onStartLearning: jest.fn(), onViewFullInsight: jest.fn(), colors: {}, s: {} };
const shown = () => JSON.stringify(screen.toJSON());

test('a login streak with no study is not shown as progress', async () => {
  await render(<AIWeeklyInsightCard {...base} week={{ minutes: 0, activeDays: 0, topics: 0 }} />);
  expect(screen.getByText('Kabir has not studied this week yet.')).toBeTruthy();
  expect(screen.getByText('No topic finished this week yet')).toBeTruthy();
  expect(shown()).not.toMatch(/progressing well|\+\d+%/);
});

test('shows the recorded numbers for this week', async () => {
  await render(<AIWeeklyInsightCard {...base} week={{ minutes: 45, activeDays: 2, topics: 1 }} />);
  expect(screen.getByText('Studied on 2 days this week')).toBeTruthy();
  expect(screen.getByText('1 topic finished this week')).toBeTruthy();
});

test('claims nothing before the week has loaded', async () => {
  await render(<AIWeeklyInsightCard {...base} week={null} />);
  expect(shown()).not.toMatch(/not studied|this week yet/);
});
