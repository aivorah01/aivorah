import React from 'react';
import { render, screen } from '@testing-library/react-native';
import BottomGrid from '../../components/BottomGrid';

const child: any = { id: 'c1', name: 'Kabir', xpPoints: 40, currentStreak: 5, studyTimeMinutes: 0, assignmentsDone: 1, completedTopics: [] };

test('a streak without study time is not described as focused or consistent learning', async () => {
  await render(<BottomGrid child={child} subjectPerf={[]} badges={[]} isWide={false} onViewHighlights={jest.fn()} onViewReport={jest.fn()} onViewBadges={jest.fn()} colors={{} as any} s={{}} />);
  expect(screen.getByText('Not Started Yet')).toBeTruthy();
  expect(screen.getByText('Days in a row using Aivorah')).toBeTruthy();
  expect(JSON.stringify(screen.toJSON())).not.toMatch(/Focused|Consistent|Personal Best|AI Recommendation/);
});
