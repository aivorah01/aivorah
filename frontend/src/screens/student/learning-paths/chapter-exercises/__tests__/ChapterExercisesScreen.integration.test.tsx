// ChapterExercisesScreen with its real hook, API client and question cards; fetch is mocked.
import React from 'react';
import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import ChapterExercisesScreen from '../ChapterExercisesScreen';

jest.setTimeout(15000);

jest.mock('../../../../../services/authHeader', () => ({
  authHeader: jest.fn(async () => ({ Authorization: 'Bearer tok' })),
}));
jest.mock('../../../../../config/learningPathsServerUrl', () => ({ __esModule: true, default: 'http://lp.test' }));
jest.mock('../../../../../context/ThemeContext', () => ({
  useTheme: () => ({ isDark: true, colors: {
    bgDark: '#000', cardDark: '#111', borderColor: '#333', textMain: '#fff', textMuted: '#888', textDim: '#666', primary: '#fa0',
  } }),
}));
jest.mock('../../../../../components/common/Header', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use imports
  const { View, Text, TouchableOpacity } = require('react-native');
  return {
    __esModule: true,
    default: ({ title, onBack, renderContent }: any) => (
      <View>
        <Text>{title}</Text>
        <TouchableOpacity testID="back" onPress={onBack}><Text>Back</Text></TouchableOpacity>
        {renderContent?.()}
      </View>
    ),
  };
});
jest.mock('../../../../../components/common/ScreenLayout', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use imports
  const { View } = require('react-native');
  return { __esModule: true, default: ({ children }: any) => <View>{children}</View> };
});

const CHAPTER = {
  pdfFile: 'jesc101.pdf', curriculum: 'CBSE', grade: 10, subject: 'Science', chapterNo: 1,
  chapterTitle: 'Chemical Reactions and Equations', pageFrom: 14, pageTo: 16,
  sections: [
    {
      heading: 'EXERCISES', page: 14,
      questions: [
        {
          number: '1', type: 'mcq', text: 'Which of the statements about the reaction below are incorrect?\n2PbO(s) + C(s) → 2Pb(s) + CO₂(g)',
          parts: [{ label: '(a)', text: 'Lead is getting reduced.' }, { label: '(b)', text: 'Carbon dioxide is getting oxidised.' }],
          options: [{ label: '(i)', text: '(a) and (b)' }, { label: '(ii)', text: '(a) and (c)' }],
        },
        { number: '4', type: 'short', text: 'What is a balanced chemical equation? Why should chemical equations be balanced?' },
        {
          number: '5', type: 'short', text: 'Translate the following statements into chemical equations and then balance them.',
          parts: [{ label: '(a)', text: 'Hydrogen gas combines with nitrogen to form ammonia.' }, { label: '(b)', text: 'Hydrogen sulphide gas burns in air to give water and sulpur dioxide.' }],
        },
      ],
    },
    { heading: 'Group Activity', instructions: 'Perform the following activity.', questions: [{ number: '1', type: 'activity', text: 'Take four beakers and label them as A, B, C and D.', hasFigure: true, page: 16 }] },
  ],
  answers: { '0:4': { answer: 'Equal atoms on both sides.', verdict: 'partly', feedback: 'Good start. Why must it be balanced?' } },
};

const json = (data: any, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 404, json: async () => data });
const nav = () => ({ navigate: jest.fn(), openDrawer: jest.fn() });
const route = { params: { pdfFile: 'jesc101.pdf', subject: 'Science', grade: 'Grade 10', curriculum: 'CBSE', chapterNo: 1, chapterTitle: 'Chemical Reactions and Equations' } };

beforeEach(() => {
  global.fetch = jest.fn((url: string, init?: any) => {
    if (init?.method === 'POST') {
      const body = JSON.parse(init.body);
      return json({ verdict: body.questionKey === '0:5(a)' ? 'correct' : 'not_yet', feedback: `Checked ${body.questionKey}` });
    }
    return json(CHAPTER);
  }) as any;
});

test('shows the book headings, numbering, options and sub-parts, with saved answers and progress', async () => {
  await render(<ChapterExercisesScreen navigation={nav()} route={route} />);
  expect(await screen.findByText('EXERCISES')).toBeTruthy();
  expect((global.fetch as jest.Mock).mock.calls[0][0]).toBe('http://lp.test/chapter-exercises/jesc101.pdf');
  expect((global.fetch as jest.Mock).mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
  expect(screen.getByText('Chapter 1: Chemical Reactions and Equations')).toBeTruthy();
  expect(screen.getByText(/pages 14-16 of the chapter/)).toBeTruthy();
  expect(screen.getByText('Group Activity')).toBeTruthy();
  expect(screen.getByText('Perform the following activity.')).toBeTruthy();
  // The MCQ shows its statements (a)/(b) as text and its options (i)/(ii) as choices.
  expect(screen.getByText('(a) Lead is getting reduced.')).toBeTruthy();
  expect(screen.getByTestId('choice-0:1-(ii)')).toBeTruthy();
  // Q5 has one answer box per part.
  expect(screen.getByTestId('check-0:5(a)')).toBeTruthy();
  expect(screen.getByTestId('check-0:5(b)')).toBeTruthy();
  // The saved answer to Q4 comes back with its feedback.
  expect(screen.getByDisplayValue('Equal atoms on both sides.')).toBeTruthy();
  expect(screen.getByText('Almost there')).toBeTruthy();
  expect(screen.getByText(/Look at the figure in your textbook \(page 16/)).toBeTruthy();
  expect(screen.getByTestId('exercises-progress').props.children.join('')).toBe('1 of 4 answered');
});

test('picking an option and typing a part answer are checked by key and show the feedback', async () => {
  const user = userEvent.setup();
  await render(<ChapterExercisesScreen navigation={nav()} route={route} />);
  await screen.findByText('EXERCISES');

  await user.press(screen.getByTestId('choice-0:1-(ii)'));
  await user.press(screen.getByTestId('check-0:1'));
  await waitFor(() => expect(screen.getByTestId('feedback-0:1')).toBeTruthy());
  const post = (global.fetch as jest.Mock).mock.calls.find((c) => c[1]?.method === 'POST');
  expect(post[0]).toBe('http://lp.test/chapter-exercises/jesc101.pdf/check');
  expect(JSON.parse(post[1].body)).toEqual({ questionKey: '0:1', answer: '(ii) (a) and (c)' });
  expect(screen.getByText('Not yet')).toBeTruthy();

  const boxes = screen.getAllByPlaceholderText('Write your answer…');
  await user.type(boxes[1], 'N2 + 3H2 → 2NH3');
  await user.press(screen.getByTestId('check-0:5(a)'));
  await waitFor(() => expect(screen.getByText('Checked 0:5(a)')).toBeTruthy());
  expect(screen.getByText('Well done!')).toBeTruthy();
});

test('the Check button stays off until something is written', async () => {
  await render(<ChapterExercisesScreen navigation={nav()} route={route} />);
  await screen.findByText('EXERCISES');
  expect(screen.getByTestId('check-0:5(b)')).toBeDisabled();
});

test('a failed check shows the server message and keeps the answer', async () => {
  global.fetch = jest.fn((url: string, init?: any) => (init?.method === 'POST'
    ? json({ code: 'check_failed', error: "I couldn't check your answer just now. Please try again." }, false)
    : json(CHAPTER))) as any;
  const user = userEvent.setup();
  await render(<ChapterExercisesScreen navigation={nav()} route={route} />);
  await screen.findByText('EXERCISES');
  await user.type(screen.getAllByPlaceholderText('Write your answer…')[2], 'H2S + O2');
  await user.press(screen.getByTestId('check-0:5(b)'));
  expect(await screen.findByTestId('check-error-0:5(b)')).toHaveTextContent(/couldn't check your answer/);
  expect(screen.getByDisplayValue('H2S + O2')).toBeTruthy();
});

test('a chapter without published exercises says they are being prepared; Back returns to the chapter', async () => {
  global.fetch = jest.fn(() => json({ code: 'not_ready', error: 'The exercises for this chapter are being prepared.' }, false)) as any;
  const n = nav();
  const user = userEvent.setup();
  await render(<ChapterExercisesScreen navigation={n} route={route} />);
  expect(await screen.findByTestId('exercises-not-ready')).toBeTruthy();
  expect(screen.getByText('The exercises for this chapter are being prepared.')).toBeTruthy();
  expect(screen.queryByText('Try again')).toBeNull();
  await user.press(screen.getByTestId('back'));
  expect(n.navigate).toHaveBeenCalledWith('SubjectSyllabus', { subject: 'Science', grade: 'Grade 10', curriculum: 'CBSE', chapterTitle: 'Chemical Reactions and Equations' });
});

test('a network failure offers Try again, which reloads', async () => {
  let calls = 0;
  global.fetch = jest.fn(() => { calls += 1; return calls === 1 ? Promise.reject(new Error('offline')) : json(CHAPTER); }) as any;
  const user = userEvent.setup();
  await render(<ChapterExercisesScreen navigation={nav()} route={route} />);
  expect(await screen.findByTestId('exercises-error')).toBeTruthy();
  await user.press(screen.getByText('Try again'));
  expect(await screen.findByText('EXERCISES')).toBeTruthy();
});

test('the four parts: Question bank, Illustrations, FAQs and Assessment rubric', async () => {
  const full = {
    ...CHAPTER,
    curriculum: 'ICSE',
    illustrations: [{ title: 'Example 1', problem: 'Balance H₂ + O₂ → H₂O.', steps: ['Count the atoms on each side.'], answer: '2H₂ + O₂ → 2H₂O' }],
    faqs: [{ question: 'Why balance an equation?', answer: 'Mass is conserved.' }, { question: 'What is a reactant?', answer: 'A substance that reacts.' }],
    rubric: { criteria: [{ criterion: 'Balancing', excellent: 'All atoms equal', good: 'One slip', developing: 'Two slips', beginning: 'Not balanced' }], byType: { short: 'Two correct points.' } },
  };
  (global.fetch as jest.Mock).mockImplementation(() => json(full));
  const user = userEvent.setup();
  await render(<ChapterExercisesScreen navigation={nav()} route={route} />);
  await screen.findByText('EXERCISES');
  expect(screen.getByText(/Practice from your ICSE study material/)).toBeTruthy();
  expect(screen.getByText('Question bank (4)')).toBeTruthy();

  await user.press(screen.getByTestId('practice-tab-illustrations'));
  expect(screen.getByText('Balance H₂ + O₂ → H₂O.')).toBeTruthy();
  expect(screen.getByText('Count the atoms on each side.')).toBeTruthy();
  expect(screen.queryByText('EXERCISES')).toBeNull();

  await user.press(screen.getByTestId('practice-tab-faqs'));
  expect(screen.getByText('Mass is conserved.')).toBeTruthy(); // the first FAQ starts open
  expect(screen.queryByText('A substance that reacts.')).toBeNull();
  await user.press(screen.getByTestId('practice-faq-1'));
  expect(screen.getByText('A substance that reacts.')).toBeTruthy();

  await user.press(screen.getByTestId('practice-tab-rubric'));
  expect(screen.getByText('Balancing')).toBeTruthy();
  expect(screen.getByText('All atoms equal')).toBeTruthy();
  expect(screen.getByText(/Two correct points./)).toBeTruthy();
});

test('a part not built yet says it is being prepared', async () => {
  const user = userEvent.setup();
  await render(<ChapterExercisesScreen navigation={nav()} route={route} />);
  await screen.findByText('EXERCISES');
  await user.press(screen.getByTestId('practice-tab-faqs'));
  expect(screen.getByTestId('practice-faqs-empty')).toBeTruthy();
  await user.press(screen.getByTestId('practice-tab-rubric'));
  expect(screen.getByTestId('practice-rubric-empty')).toBeTruthy();
});
