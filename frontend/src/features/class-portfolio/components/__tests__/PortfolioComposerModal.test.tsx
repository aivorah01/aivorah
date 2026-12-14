import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import PortfolioComposerModal from '../PortfolioComposerModal';
import { createPost } from '../../api/classPortfolioApi';

jest.mock('expo-image-picker', () => ({}));
jest.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ user: { email: 'teacher@school.test' } }) }));
jest.mock('../../../../context/ThemeContext', () => ({
  useTheme: () => ({ colors: {
    accentYellow: '#b50', textDim: '#666', textMuted: '#555', textMain: '#222', textHeading: '#111',
    borderColor: '#ddd', cardDark: '#fff', bgDark: '#fafafa',
  } }),
}));
jest.mock('../../api/classPortfolioApi', () => ({
  ...jest.requireActual('../../api/classPortfolioApi'),
  createPost: jest.fn().mockResolvedValue({}),
  fetchFolders: jest.fn().mockResolvedValue([]),
}));

test('saves a draft with the class, both student tags, an outcome and private visibility', async () => {
  const onSaved = jest.fn();
  await render(<PortfolioComposerModal
    grade="Grade 8" section="A" onClose={jest.fn()} onSaved={onSaved}
    workspace={{
      students: [{ id: 's1', name: 'Asha', curriculum: 'CBSE' }, { id: 's2', name: 'Ravi', curriculum: 'CBSE' }],
      academicYear: null, assignmentCount: 0, completedAssignments: 0, learningOutcomes: ['Test a hypothesis'],
      skills: [], upcoming: [],
    }}
  />);
  await fireEvent.changeText(screen.getByPlaceholderText('What did the class get up to today?'), 'Our energy project');
  await fireEvent.press(screen.getByText('+ Add students'));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Asha' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Ravi' }));
  await fireEvent.press(screen.getByText('Test a hypothesis'));
  await fireEvent.press(screen.getByText('Private'));
  await fireEvent.press(screen.getByText('Save draft'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(createPost).toHaveBeenCalledWith(expect.objectContaining({
    grade: 'Grade 8', section: 'A', status: 'draft', visibility: 'private',
    studentIds: ['s1', 's2'], learningOutcomes: ['Test a hypothesis'],
  }));
});
