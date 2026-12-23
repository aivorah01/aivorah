// SkillLessonsAdminScreen with its real API client; fetch is mocked.
import React from 'react';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import SkillLessonsAdminScreen from '../SkillLessonsAdminScreen';

jest.setTimeout(15000);

jest.mock('../../../../services/authHeader', () => ({ authHeader: jest.fn(async () => ({ Authorization: 'Bearer tok' })) }));
jest.mock('../../../../config/learningServerUrls', () => ({ TEACHING_SERVER_URL: 'http://t.test', CONTENT_SERVER_URL: 'http://c.test', ENGINES_SERVER_URL: 'http://e.test' }));
jest.mock('../../../../context/ThemeContext', () => ({ useTheme: () => ({ isDark: false, colors: require('../../../../theme').companyAdminLightColors }) }));
jest.mock('../../../../components/common/Header', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: ({ title }: any) => <Text>{title}</Text> };
});
jest.mock('../../../../components/common/ScreenLayout', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: ({ children }: any) => <View>{children}</View> };
});

const lesson = (id: string, kind: string) => ({
  id, version: 1, conceptId: 'pv', microSkillId: 'm', kind, title: `Title ${id}`, goal: 'Goal', provenance: 'Written here', reviewStatus: 'in_review',
  steps: [{ type: 'see', text: 'Look', visual: { kind: 'array', rows: 2, cols: 3 } }, { type: 'practice', id: 'p1', answerType: 'choice', prompt: 'Which?', options: [{ id: 'a', text: 'Six' }, { id: 'b', text: 'Five' }], answer: 'a', hints: ['Count'], solution: 'Two threes' }],
});
let overview: any; let engines: any; let posts: any[]; let refuse: string | null;
const json = (data: any, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => data });
beforeEach(() => {
  posts = []; refuse = null;
  overview = {
    content: { version: '1.0.0', provenance: 'Proposed', reviewStatus: 'in_review', concepts: [{ id: 'pv', title: 'Place value', description: 'd', subject: 'Mathematics', grades: [3, 4], prerequisites: [], subConcepts: [{ id: 'pv.a', title: 'What a digit is worth', microSkillIds: ['m'] }], microSkills: [{ id: 'm', title: 'Find a digit', objectives: [{ id: 'm.1', text: 'Say what a digit is worth.' }] }] }] },
    lessons: [lesson('l1', 'idea'), lesson('l2', 'worked')], chapters: [], coverage: { concepts: 1, withChapter: 0, microSkills: 1, microSkillsWithLesson: 0, lessons: 2, lessonsApproved: 0 },
  };
  engines = { engines: ['content', 'assessment', 'teaching'].map((e) => ({ id: `id-${e}`, engineId: e, title: `${e} engine`, needs: `${e}.v1`, baseUrl: `self:/${e}`, version: '1.0.0', contract: `${e}.v1`, status: 'active', health: { healthy: e !== 'teaching', checkedAt: '2026-12-23T08:00:00Z', ms: 4 } })), events: { waiting: [] } };
  global.fetch = jest.fn((url: string, init: any) => {
    if (init.method === 'POST') {
      const body = JSON.parse(init.body);
      posts.push({ url, body });
      if (refuse) return json({ error: refuse, code: 'x' }, 409);
      if (url.endsWith('/lessons/review')) overview = { ...overview, lessons: overview.lessons.map((l: any) => (l.id === body.lessons[0].id ? { ...l, reviewStatus: body.status } : l)) };
      return json({ id: 'x', changed: 1 });
    }
    if (url.includes('/admin/overview')) return json(overview);
    if (url.includes('/admin/engines')) return json(engines);
    return json({ kpis: { lessons: { started: 4, completed: 3 }, learners: 2, practice: { total: 8, alone: 6, withHelp: 1, shown: 1 }, checkedAfter: 2, gain: { compared: 0, better: 0, average: null }, mixUps: { compared: 0, better: 0 }, reasons: { mix_up: 3 } } });
  }) as any;
});
const open = async () => { const user = userEvent.setup(); await render(<SkillLessonsAdminScreen navigation={{}} />); await screen.findByTestId('lesson-l1'); return user; };

test('a lesson must be opened before it can be approved', async () => {
  const user = await open();
  expect(screen.queryByTestId('approve-l1')).toBeNull();
  await user.press(screen.getByTestId('read-l1'));
  expect(screen.getByText('Answer: Six')).toBeTruthy();
  expect(screen.getByTestId('picture-array')).toBeTruthy();
  await user.press(screen.getByTestId('approve-l1'));
  await waitFor(() => expect(screen.queryByTestId('lesson-l1')).toBeNull());
  expect(posts[0].body).toEqual({ lessons: [{ id: 'l1', version: 1 }], status: 'approved' });
});

test('the skill map never claims a whole syllabus, and a chapter needs a source', async () => {
  const user = await open();
  await user.press(screen.getByTestId('lessons-tab-skills'));
  expect(screen.getByText(/does not cover a whole syllabus/)).toBeTruthy();
  expect(screen.getByText('What a digit is worth')).toBeTruthy();
  expect(screen.getByText('The student can: Say what a digit is worth.')).toBeTruthy();
  await user.press(screen.getByTestId('chapter-add'));
  await user.type(screen.getByTestId('chapter-board'), 'CBSE');
  await user.type(screen.getByTestId('chapter-grade'), '4');
  await user.type(screen.getByTestId('chapter-title'), 'Numbers');
  await user.press(screen.getByTestId('chapter-skill-pv'));
  await user.press(screen.getByTestId('chapter-save'));
  expect(posts).toHaveLength(0); // no source yet
  await user.type(screen.getByTestId('chapter-source'), 'Book, page 3');
  await user.press(screen.getByTestId('chapter-save'));
  await waitFor(() => expect(posts[0]?.body).toEqual({ board: 'CBSE', grade: 4, subject: 'Mathematics', title: 'Numbers', source: 'Book, page 3', sourceType: 'source_extracted', conceptIds: ['pv'] }));
});

test('engines show their real health, and turning one off is asked twice', async () => {
  const user = await open();
  await user.press(screen.getByTestId('lessons-tab-engines'));
  await screen.findByTestId('engines');
  expect(screen.getAllByText('Working')).toHaveLength(2);
  expect(screen.getByText('Not answering')).toBeTruthy();
  await user.press(screen.getByTestId('off-content'));
  expect(posts).toHaveLength(0);
  await user.press(screen.getByTestId('off-yes-content'));
  await waitFor(() => expect(posts[0].url).toBe('http://e.test/v1/admin/engines/id-content/disable'));
});

test('an engine that cannot do the job: the reason is shown', async () => {
  const user = await open();
  await user.press(screen.getByTestId('lessons-tab-engines'));
  await user.press(await screen.findByTestId('engine-add'));
  await user.type(screen.getByTestId('engine-url'), 'https://x.test');
  refuse = 'This address is not allowed.';
  await user.press(screen.getByTestId('engine-save'));
  expect(await screen.findByText('This address is not allowed.')).toBeTruthy();
});

test('numbers with nothing to compare say so instead of zero', async () => {
  const user = await open();
  await user.press(screen.getByTestId('lessons-tab-numbers'));
  await screen.findByTestId('lesson-numbers');
  expect(screen.getByText('75%')).toBeTruthy();
  expect(screen.getAllByText('None yet')).toHaveLength(2);
});

test('an older skill map without sub-concepts still lists its small skills', async () => {
  const [{ subConcepts, microSkills, ...skill }] = overview.content.concepts;
  overview = { ...overview, content: { ...overview.content, concepts: [{ ...skill, microSkills: [{ id: 'm', title: 'Find a digit' }] }] } };
  const user = await open();
  await user.press(screen.getByTestId('lessons-tab-skills'));
  expect(screen.getByText('Find a digit')).toBeTruthy();
});
