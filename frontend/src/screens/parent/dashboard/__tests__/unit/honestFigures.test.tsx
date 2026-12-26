// The parent dashboard shows measured figures only: opening the app is not called learning,
// and no mood, learning style or "personal best" is made up from it.
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import BottomGrid from '../../components/BottomGrid';
import ChildrenSection from '../../components/ChildrenSection';

jest.mock('../../components/ChildCard', () => () => null);
jest.mock('../../../onboarding/components/AddYourChild', () => () => null);

const colors: any = { accentYellow: '#c90', textDim: '#999', textMain: '#111', textMuted: '#666' };
const s: any = new Proxy({}, { get: () => ({}) });
const child: any = { id: 'c1', name: 'Kabir', grade: 'Grade 8', xpPoints: 40, completedTopics: [], currentStreak: 5, studyTimeMinutes: 0, assignmentsDone: 2, challengesCompleted: 0 };
const INVENTED = /Personal Best|Consistent|AI Recommendation|tomorrow|Mood|Focused|going strong|Learning Style|this month/;

const grid = (c: any) => render(<BottomGrid child={c} subjectPerf={[]} badges={[]} isWide={false} onViewHighlights={jest.fn()} onViewReport={jest.fn()} onViewBadges={jest.fn()} colors={colors} s={s} />);
const section = (c: any) => render(<ChildrenSection childrenList={[c]} childrenLoading={false} selectedChild={c} onSelectChild={jest.fn()} onViewCreds={jest.fn()} onAddChild={jest.fn()} isWide={false} colors={colors} s={s} />);

test('a streak without study time is shown as opening the app, not as learning', async () => {
  await grid(child);
  expect(screen.getByText('No study time yet')).toBeTruthy();
  expect(screen.getByText('Opened Aivorah every day')).toBeTruthy();
  expect(screen.getByText('40 points in total')).toBeTruthy();
  expect(screen.getByText('2 completed so far')).toBeTruthy();
  expect(screen.queryByText(INVENTED)).toBeNull();
});

test('a child with nothing yet gets no invented highlight', async () => {
  await grid({ ...child, xpPoints: 0, currentStreak: 0, assignmentsDone: 0 });
  expect(screen.getByText('No highlights yet')).toBeTruthy();
});

test('the facts beside the child are the measured ones', async () => {
  await section({ ...child, studyTimeMinutes: 180 });
  expect(screen.getByText('5 days in a row')).toBeTruthy();
  expect(screen.getByText('3h studied in total')).toBeTruthy();
  expect(screen.getByText('Not known yet')).toBeTruthy();
  expect(screen.queryByText(INVENTED)).toBeNull();
});
