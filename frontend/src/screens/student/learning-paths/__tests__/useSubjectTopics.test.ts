import { renderHook, waitFor } from '@testing-library/react-native';
import { useSubjectTopics } from '../hooks/useSubjectTopics';
import { measureSubjectProgress } from '../subjectProgress';
import type { SubjectData } from '../types';

const mockUnits = jest.fn();
jest.mock('../subject-syllabus/api', () => ({
  fetchPublishedSyllabus: (...args: any[]) => mockUnits(...args),
  getCuratedSyllabus: () => null,
}));

const unit = (unitNo: number, title: string) => ({ unitNo, title, topics: [{ id: title, name: title, kind: '', page: '' }] });
const hindi = (chapters: SubjectData['chapters']): SubjectData[] => [{ subject: 'Hindi', topicCount: 0, topics: [], chapters }];

async function load(subjects: SubjectData[]) {
  const { result } = await renderHook(() => useSubjectTopics(subjects, 'CBSE', 'Grade 8', true));
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result.current.subjects;
}

test('chapters listed only as "Chapter N" take their real name, so the topic total is known', async () => {
  mockUnits.mockResolvedValue([unit(1, 'लाख की चूड़ियाँ'), unit(2, 'बस की यात्रा')]);
  const subjects = await load(hindi([{ unitNo: 1, title: 'Chapter 1' }, { unitNo: 2, title: 'Chapter 2' }]));
  expect(subjects[0].chapters?.map(c => c.title)).toEqual(['लाख की चूड़ियाँ', 'बस की यात्रा']);
  expect(measureSubjectProgress(subjects, new Set(['बस की यात्रा']))[0]).toMatchObject({ done: 1, total: 2, pct: 50 });
});

test('a chapter with a real name but no topics still leaves the total unknown', async () => {
  mockUnits.mockResolvedValue([unit(1, 'Yoga')]);
  const subjects = await load(hindi([{ unitNo: 1, title: 'Yoga' }, { unitNo: 2, title: 'Athletics' }]));
  expect(measureSubjectProgress(subjects, new Set())[0].pct).toBeNull();
});

test('a numbered chapter the syllabus does not have leaves the total unknown', async () => {
  mockUnits.mockResolvedValue([unit(1, 'Yoga')]);
  const subjects = await load(hindi([{ unitNo: 1, title: 'Chapter 1' }, { unitNo: 2, title: 'Chapter 2' }]));
  expect(measureSubjectProgress(subjects, new Set())[0].pct).toBeNull();
});
