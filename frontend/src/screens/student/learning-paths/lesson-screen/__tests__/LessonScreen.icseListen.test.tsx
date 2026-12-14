// ICSE Listen looks and works like CBSE Listen: real LessonScreen + real ListenTab, fed the learning-paths service's
// response for an ICSE topic (Grade 1 Hindi "स्वर (Vowels)", saved from the live service and given the Listen script the
// service now builds for ICSE lessons). Left: every part with its Narrator transcript. Right: See It + Book Follow-Along,
// the book being the ICSE study-book chapter at this topic's section.
import React from 'react';
import { Image, Platform } from 'react-native';
import { render, screen, waitFor, userEvent } from '@testing-library/react-native';
import LessonScreen from '../LessonScreen';
import icseHindi from './fixtures/icse-hindi-topic.json';

jest.setTimeout(30000);

jest.mock('../../subject-syllabus/hooks/useStudentSubjectEdits', () => ({
  useStudentSubjectEdits: () => ({ edits: null, loaded: true }),
}));
jest.mock('../../../../../context/AuthContext', () => ({ useAuth: () => ({ user: { email: 's@a.com' } }) }));
jest.mock('../../../../../context/ThemeContext', () => ({
  useTheme: () => ({ colors: {
    bgDark: '#F5F3EE', cardDark: '#FFFFFF', borderColor: '#DDD', textMain: '#0B0B0B', textMuted: '#666', textDim: '#999',
    primary: '#5E7566', accentGreen: '#5E7566', accentYellow: '#9A7B2E', accentRed: '#C00', accentPurple: '#BAA467',
  }, isDark: false }),
}));
jest.mock('../../../../../context/StudentDataContext', () => ({
  useStudentData: () => ({ startTopicActivity: jest.fn(), recordStudySeconds: jest.fn() }),
}));
jest.mock('../../../../../components/common/Header', () => {
  const { View, Text } = require('react-native');
  return { __esModule: true, default: (props: any) => <View><Text>{props.title}</Text></View> };
});
jest.mock('../../../../../components/common/ScreenLayout', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: ({ children }: any) => <View>{children}</View> };
});
jest.mock('../../../../../components/common/ImageZoomModal', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: () => <View /> };
});
jest.mock('../components/AskTab', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>ask-tab</Text> };
});
jest.mock('../components/FullBookOverlay', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: () => <View /> };
});

const payload = (icseHindi as any).resources.find((r: any) => r.resourceType === 'AI_EXPLANATION').payload;
const nav = () => ({ navigate: jest.fn(), openDrawer: jest.fn(), goBack: jest.fn() });
// The params SubjectSyllabusScreen sends for an ICSE topic (syllabusLessonParams for a Qdrant topic).
const route = { params: {
  subject: 'Hindi', curriculum: 'ICSE', grade: 'Grade 1', chapterTitle: 'स्वर (Vowels)', chapterIndex: 0, topicIndex: 0,
  topicName: 'स्वर (Vowels)', byNameTopic: 'स्वर (Vowels)',
} };
const serve = (body: any) => {
  global.fetch = jest.fn(async (url: any) => ({
    ok: true,
    json: async () => (String(url).includes('topic-by-name') ? body : { units: [], resources: [] }),
  })) as any;
};
// RNTL v14 has no UNSAFE_root: walk the rendered JSON tree for the book frame.
function framesIn(node: any): any[] {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap(framesIn);
  const here = node.type === 'iframe' ? [node] : [];
  return [...here, ...(Array.isArray(node.children) ? node.children.flatMap(framesIn) : [])];
}
const openListen = async (user: any) => {
  await waitFor(() => expect(screen.getByText(/WHAT YOU.LL LEARN/)).toBeTruthy());
  await user.press((await screen.findAllByText('Listen'))[0]);
};

describe('ICSE Listen tab, like CBSE', () => {
  const realOS = Platform.OS;
  afterEach(() => { (Platform as any).OS = realOS; });

  test('every part is listed with the Narrator and its full transcript', async () => {
    serve(icseHindi);
    const user = userEvent.setup();
    await render(<LessonScreen navigation={nav()} route={route} />);
    await openListen(user);

    const script = payload.listenScript;
    expect(script.length).toBeGreaterThan(3);
    // Each part is a scene row (the CBSE play layout), each tagged Narrator.
    await waitFor(() => expect(screen.getByTestId('scene-0')).toBeTruthy());
    script.forEach((s: any, i: number) => expect(screen.getByTestId(`scene-${i}`)).toHaveTextContent(new RegExp(s.heading)));
    expect(screen.getAllByText('Narrator').length).toBeGreaterThanOrEqual(script.length);
    // The whole transcript is on screen, not just the current part's.
    for (const s of script) for (const line of s.lines) expect(screen.getByText(line.text)).toBeTruthy();
  });

  test('the right side has See It (the lesson\'s own table) and Book Follow-Along', async () => {
    serve(icseHindi);
    const user = userEvent.setup();
    await render(<LessonScreen navigation={nav()} route={route} />);
    await openListen(user);

    expect(await screen.findByTestId('listen-visual-board')).toBeTruthy();
    expect(screen.getByTestId('board-tab-visual')).toHaveTextContent(/See It/);
    expect(screen.getByTestId('board-tab-book')).toHaveTextContent(/Book Follow-Along/);
    // The opening part borrows the first picture, so See It is never blank.
    expect(screen.getByTestId('scene-visual-table')).toBeTruthy();
    expect(screen.getByText('हिंदी स्वर')).toBeTruthy();
  });

  test('Book Follow-Along opens the ICSE study-book chapter at this topic\'s section', async () => {
    serve(icseHindi);
    const user = userEvent.setup();
    await render(<LessonScreen navigation={nav()} route={route} />);
    await openListen(user);
    // The book frame is drawn on the web only.
    (Platform as any).OS = 'web';
    await user.press(await screen.findByTestId('board-tab-book'));

    const frames = framesIn(screen.toJSON());
    expect(frames).toHaveLength(1);
    expect(frames[0].props.src).toBe(`${payload.bookUrl}#page=${payload.pdfPage}&view=FitH&navpanes=0&pagemode=none`);
    expect(payload.bookUrl).toMatch(/\/icse\/book\?grade=Grade\+1&subject=Hindi&chapter=1$/);
  });

  test('an ISC open textbook (CC BY) opens from page 1 with its credit and licence under the book', async () => {
    const open = {
      ...payload,
      bookUrl: 'https://proj.supabase.co/storage/v1/object/public/isc-books/grade11/physics/chapter-10.pdf',
      bookTitle: 'OpenStax College Physics, ch. 11, 12 · CC BY 4.0 · free at openstax.org',
      bookCredit: 'Chapters 11, 12 of College Physics by Paul Peter Urone, Roger Hinrichs, OpenStax, licensed under CC BY 4.0. Excerpted and compressed by Aivorah. Free at openstax.org.',
      bookCreditUrl: 'https://openstax.org/details/books/college-physics',
      bookLicenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
      pdfPage: 1,
    };
    serve({ ...icseHindi, resources: (icseHindi as any).resources.map((r: any) => (r.resourceType === 'AI_EXPLANATION' ? { ...r, payload: open } : r)) });
    const user = userEvent.setup();
    await render(<LessonScreen navigation={nav()} route={route} />);
    await openListen(user);
    (Platform as any).OS = 'web';
    await user.press(await screen.findByTestId('board-tab-book'));

    expect(framesIn(screen.toJSON())[0].props.src).toBe(`${open.bookUrl}#page=1&view=FitH&navpanes=0&pagemode=none`);
    const credit = screen.getByTestId('book-credit');
    expect(credit).toHaveTextContent(/College Physics by Paul Peter Urone, Roger Hinrichs, OpenStax, licensed under CC BY 4\.0/);
    expect(credit).toHaveTextContent(/Source/);
    expect(credit).toHaveTextContent(/Licence/);
  });

  // Pictures, like CBSE: the service puts the open book's figures for this topic into the Learn blocks and onto the
  // Listen script, each captioned with its CC BY credit.
  test('an ISC topic shows the open book\'s figure in Learn and on See It, with its credit', async () => {
    const url = 'https://proj.supabase.co/storage/v1/object/public/isc-books/figures/physics/ch-11/11-2.jpg';
    const caption = 'Figure 11.2: A fluid exerts pressure on every wall of its container. (OpenStax College Physics, CC BY 4.0)';
    // jest-expo's fake image loader does not match this React Native version's promise-style getSize.
    const size = jest.spyOn(Image, 'getSize').mockImplementation(((_u: string, ok?: (w: number, h: number) => void) => { ok?.(900, 500); }) as any);
    const withFigure = {
      ...payload,
      blocks: [payload.blocks[0], { type: 'image', url, caption }, ...payload.blocks.slice(1)],
      listenScript: [{ ...payload.listenScript[0], visual: { kind: 'image', url, caption } }, ...payload.listenScript.slice(1)],
    };
    serve({ ...icseHindi, resources: (icseHindi as any).resources.map((r: any) => (r.resourceType === 'AI_EXPLANATION' ? { ...r, payload: withFigure } : r)) });
    const user = userEvent.setup();
    await render(<LessonScreen navigation={nav()} route={route} />);

    await waitFor(() => expect(screen.getByText(/WHAT YOU.LL LEARN/)).toBeTruthy());
    expect(screen.getByText(caption)).toBeTruthy();
    expect(screen.getByLabelText(/^Zoom picture/)).toBeTruthy();

    await user.press((await screen.findAllByText('Listen'))[0]);
    expect(await screen.findByTestId('board-tab-visual')).toHaveTextContent(/See It/);
    expect(screen.getAllByText(caption).length).toBeGreaterThan(0);
    size.mockRestore();
  });

  // ICSE Class 6-10: a short lesson with only its introduction (no blocks) gets the book's pictures as `figures`,
  // drawn by the Learn gallery, and on the Listen board.
  test('an ICSE lesson with no blocks shows the book figures in the Learn gallery and on See It', async () => {
    const size = jest.spyOn(Image, 'getSize').mockImplementation(((_u: string, ok?: (w: number, h: number) => void) => { ok?.(900, 500); }) as any);
    const url = 'https://proj.supabase.co/storage/v1/object/public/isc-books/figures/biology/ch-32/32-20.jpg';
    const caption = 'Figure 32.20: The structures of dicot and monocot seeds are shown. (OpenStax Biology, CC BY 4.0)';
    const short = {
      intro: 'Monocots have one cotyledon; dicots have two.',
      body: [],
      bookUrl: payload.bookUrl,
      bookTitle: payload.bookTitle,
      pdfPage: 2,
      figures: [{ url, caption }, { url: 'http://insecure.example/x.jpg', caption: 'never shown' }],
      listenScript: [{
        card: null, heading: 'Introduction', text: 'Monocots have one cotyledon; dicots have two.',
        lines: [{ speaker: 'Narrator', text: 'Monocots have one cotyledon; dicots have two.', page: 2 }],
        visual: { kind: 'image', url, caption },
      }],
    };
    serve({ ...icseHindi, resources: (icseHindi as any).resources.map((r: any) => (r.resourceType === 'AI_EXPLANATION' ? { ...r, payload: short } : r)) });
    const user = userEvent.setup();
    await render(<LessonScreen navigation={nav()} route={route} />);

    expect(await screen.findByText(caption)).toBeTruthy();
    expect(screen.queryByText('never shown')).toBeNull();

    await user.press((await screen.findAllByText('Listen'))[0]);
    expect(await screen.findByTestId('board-tab-visual')).toHaveTextContent(/See It/);
    expect(screen.getAllByText(caption).length).toBeGreaterThan(0);
    size.mockRestore();
  });

  test('the ICSE study book (not an open book) shows no credit line', async () => {
    serve(icseHindi);
    const user = userEvent.setup();
    await render(<LessonScreen navigation={nav()} route={route} />);
    await openListen(user);
    await user.press(await screen.findByTestId('board-tab-book'));
    expect(screen.queryByTestId('book-credit')).toBeNull();
  });

  test('ICSE Maths (no AI Tutor): the parts are read with the Narrator and the board is on the right', async () => {
    serve(icseHindi);
    const user = userEvent.setup();
    await render(<LessonScreen navigation={nav()} route={{ params: { ...route.params, subject: 'Mathematics' } }} />);
    await waitFor(() => expect(screen.getByText(/WHAT YOU.LL LEARN/)).toBeTruthy());
    await user.press((await screen.findAllByText('AI Tutor'))[0]);

    expect(await screen.findByTestId('listen-visual-board')).toBeTruthy();
    expect(screen.getByTestId('board-tab-book')).toBeTruthy();
    expect(screen.getByText(payload.listenScript[0].heading)).toBeTruthy();
    expect(screen.getByText(payload.listenScript[0].lines[0].text)).toBeTruthy();
  });

  test('without the service\'s Listen script (the old response) there was no board — the bug this guards', async () => {
    const { listenScript, ...old } = payload;
    void listenScript;
    serve({ ...icseHindi, resources: (icseHindi as any).resources.map((r: any) => (r.resourceType === 'AI_EXPLANATION' ? { ...r, payload: old } : r)) });
    const user = userEvent.setup();
    await render(<LessonScreen navigation={nav()} route={route} />);
    await openListen(user);

    await waitFor(() => expect(screen.getByTestId('listen-controls')).toBeTruthy());
    expect(screen.queryByTestId('listen-visual-board')).toBeNull();
  });
});
