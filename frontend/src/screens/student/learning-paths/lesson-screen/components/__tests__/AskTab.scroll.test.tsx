// Ask Aivorah: only the AI Teacher, in one scrollable column, with this page's subject, chapter and topic.
// The coach for a wrong question shows above it only when a Test Report opened this tab.
import React from 'react';
import { render, screen, within } from '@testing-library/react-native';
import AskTab from '../AskTab';
import { makeStyles } from '../../styles';

const mockPanel = jest.fn();
jest.mock('../../../../ai-teacher/components/AITeacherPanel', () => {
  const { Text: T } = require('react-native');
  return function MockAITeacherPanel(props: any) { mockPanel(props); return <T testID="ai-teacher">teacher</T>; };
});

const mockPractice = jest.fn();
jest.mock('../../../practice-followup/components/TopicPractice', () => {
  const { Text: T } = require('react-native');
  return { __esModule: true, lessonTextOf: () => 'lesson text', default: (props: any) => { mockPractice(props); return <T testID="coach">coach</T>; } };
});

let mockUser: any = null;
jest.mock('../../../../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));

const COLORS: any = { primary: '#B8860B', textMain: '#111', textMuted: '#666', borderColor: '#ddd', cardDark: '#fff', bgDark: '#fff', accentYellow: '#B8860B', accentGreen: '#5A8A70' };

test('only the AI Teacher is in the scrollable column, with the topic as context', async () => {
  await render(
    <AskTab
      topic={{ name: 'Wisdom Paves the Way', pdfFile: 'book.pdf', pdfPage: 3 }}
      chapter={{ title: 'Wit and Wisdom' }}
      grade="Grade 8" subject="English" curriculum="CBSE" chapterIndex={0}
      colors={COLORS} styles={makeStyles(COLORS)}
    />,
  );
  const column = within(screen.getByTestId('ask-tab-scroll'));
  expect(column.getByTestId('ai-teacher')).toBeTruthy();
  expect(screen.queryByText('Practice This Skill')).toBeNull();
  expect(screen.queryByTestId('coach-buddy')).toBeNull();
  expect(screen.queryByTestId('book-pane')).toBeNull();
  expect(mockPanel.mock.calls.at(-1)[0].context).toEqual({ subject: 'English', chapter: 'Wit and Wisdom', topic: 'Wisdom Paves the Way' });
  expect(screen.getByText(/Context loaded: Grade 8 · English · Unit 1 · Wisdom Paves the Way/)).toBeTruthy();
});

test('opened from a Test Report: the coach for that question is above the AI Teacher and leads back to the report', async () => {
  mockUser = { learningBuddy: { buddyId: 'meera', customName: 'Mimi', costumeId: 'school', emotion: 'happy' } };
  const back = jest.fn();
  const request = { attemptId: 'a1', questionIndex: 2, mode: 'explain' as const, nonce: 1 };
  await render(
    <AskTab
      coachRequest={request} onBackToReport={back} topicId="t1"
      topic={{ name: 'A Letter to God' }} chapter={{ title: 'A Letter to God' }}
      grade="Grade 10" subject="English" curriculum="CBSE" chapterIndex={0}
      colors={COLORS} styles={makeStyles(COLORS)}
    />,
  );
  const column = within(screen.getByTestId('ask-tab-scroll'));
  expect(column.getByText('Practice This Skill')).toBeTruthy();
  expect(column.getByLabelText('Mimi, your Learning Buddy')).toBeTruthy();
  expect(column.getByText('Talk to Mimi')).toBeTruthy();
  expect(column.getByTestId('coach')).toBeTruthy();
  expect(column.getByTestId('ai-teacher')).toBeTruthy();
  const props = mockPractice.mock.calls.at(-1)[0];
  expect(props).toMatchObject({ request, topicName: 'A Letter to God', topicId: 't1', lessonText: 'lesson text' });
  props.onBackToReport('a1');
  expect(back).toHaveBeenCalledWith('a1');
});
