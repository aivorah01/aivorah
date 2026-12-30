import React from 'react';
import { render, screen } from '@testing-library/react-native';
import StudentStatsRow from '../StudentStatsRow';

const stats: any = { total: 0, activeToday: 0, attention: 0, avgProgress: null, bestStreak: null };
const colors: any = { accentGreen: '#0a0', accentBlue: '#00a', accentRed: '#a00', accentCyan: '#0aa' };

it('shows no numbers while the students are loading', async () => {
  await render(<StudentStatsRow stats={stats} loading colors={colors} gold="#aa0" styles={{}} />);
  expect(screen.queryByText('0')).toBeNull();
  expect(screen.getAllByText('…')).toHaveLength(5);
});

it('shows a real 0 once they are loaded', async () => {
  await render(<StudentStatsRow stats={stats} colors={colors} gold="#aa0" styles={{}} />);
  expect(screen.getAllByText('0').length).toBeGreaterThan(0);
});
