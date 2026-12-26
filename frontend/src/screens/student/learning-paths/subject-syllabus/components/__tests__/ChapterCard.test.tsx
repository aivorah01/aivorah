// Regression for Bug #11 follow-up (BUGS_AND_FIXES.md): `isPending` used to
// OR the server's own `pending` field with `chapter.topics.length === 0` —
// since `chapter.topics` (syllabus_topics DB rows) stays empty for virtually
// all NCERT content regardless of real Qdrant content, that second
// condition silently discarded the server's correct `pending: false` answer
// for exactly the case Bug #11's backend fix targeted. A chapter server-
// confirmed as NOT pending must render as available, not "Coming soon".

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import ChapterCard from '../ChapterCard';
import { makeStyles } from '../../styles';

const colors = {
  bgDark: '#000', cardDark: '#111', borderColor: '#333', textMain: '#fff', textMuted: '#888',
  primary: '#fa0', textDim: '#666',
} as any;
const styles = makeStyles(colors);

function renderCard(chapter: any) {
  return render(
    <ChapterCard
      chapter={chapter}
      ci={0}
      topics={chapter.topics}
      isOpen={false}
      completedSet={new Set()}
      isUnitShaped={false}
      colors={colors}
      styles={styles}
      onToggle={() => {}}
      onOpenTopic={() => {}}
    />
  );
}

describe('ChapterCard — pending/"Coming soon" (Bug #11 follow-up)', () => {
  test('server says pending: false -> renders as available, even with an empty topics array', async () => {
    await renderCard({
      unitNo: 1, title: 'Learning Objectives', pending: false, topics: [], subtopics: ['Meaning of Accounting'],
    });
    expect(screen.queryByText('Coming soon')).toBeNull();
  });

  test('server says pending: true -> renders "Coming soon"', async () => {
    await renderCard({
      unitNo: 2, title: 'Unwritten Chapter', pending: true, topics: [], subtopics: [],
    });
    expect(screen.getByText('Coming soon')).toBeTruthy();
  });

  test('no server pending field at all (curated syllabus) -> falls back to the topics-empty heuristic', async () => {
    await renderCard({ title: 'Curated Chapter', topics: [] });
    expect(screen.getByText('Coming soon')).toBeTruthy();
  });

  test('no server pending field, but real topics present -> not pending', async () => {
    await renderCard({ title: 'Curated Chapter', topics: [{ name: 'A Topic' }] });
    expect(screen.queryByText('Coming soon')).toBeNull();
  });
});

describe('ChapterCard — single-lesson chapters (Lessons coming soon only when it really is)', () => {
  const title = 'अंतिम दौर - दो: राष्ट्रीयता बनाम साम्राज्यवाद';

  test('a CBSE chapter that is one lesson with content does not say "Lessons coming soon"', async () => {
    await renderCard({ unitNo: 39, title, pending: false, topics: [{ name: title, kind: 'section', page: 1 }] });

    expect(screen.queryByText('Lessons coming soon')).toBeNull();
    expect(screen.queryByText('Coming soon')).toBeNull();
    expect(screen.getByText('1 topic')).toBeTruthy();
  });

  test('an ICSE syllabus-only chapter (server marks comingSoon) still says "Lessons coming soon"', async () => {
    await renderCard({ unitNo: 1, title: 'Numbers', pending: false, comingSoon: true, topics: [{ name: 'Numbers', comingSoon: true }] });

    expect(screen.getByText('Lessons coming soon')).toBeTruthy();
    expect(screen.getByText('Coming soon')).toBeTruthy();
  });
});

describe('ChapterCard — practice questions from the textbook (after the topics)', () => {
  const chapter = {
    unitNo: 1, title: 'Chemical Reactions and Equations', pdfFile: 'jesc101.pdf', hasExercises: true, pending: false,
    topics: [{ name: 'Chemical Equations' }, { name: 'Types of Reactions' }],
  };
  const renderWith = (ch: any, done: string[], onOpenExercises?: () => void, isOpen = true) => render(
    <ChapterCard
      chapter={ch} ci={0} topics={ch.topics} isOpen={isOpen} completedSet={new Set(done)} isUnitShaped={false}
      colors={colors} styles={styles} onToggle={() => {}} onOpenTopic={() => {}} onOpenExercises={onOpenExercises}
    />,
  );

  test('shown as the last item after the topics; a finished chapter opens the questions', async () => {
    const open = jest.fn();
    await renderWith(chapter, ['Chemical Equations', 'Types of Reactions'], open);
    expect(screen.getByText('Practice questions from the textbook')).toBeTruthy();
    expect(screen.getByTestId('chapter-exercises-note-0')).toHaveTextContent('Question bank · Illustrations · FAQs · Rubric');
    fireEvent.press(screen.getByTestId('chapter-exercises-0'));
    expect(open).toHaveBeenCalledTimes(1);
  });

  test('a unit with no textbook shows its own practice questions, without naming a textbook', async () => {
    const open = jest.fn();
    await renderWith({ ...chapter, title: 'Online Safety', pdfFile: null, practiceFile: 'f6cs105.pdf' }, [], open);
    expect(screen.getByText('Practice questions')).toBeTruthy();
    expect(screen.queryByText('Practice questions from the textbook')).toBeNull();
    fireEvent.press(screen.getByTestId('chapter-exercises-0'));
    expect(open).toHaveBeenCalledTimes(1);
  });

  test('a one-topic chapter (opens its lesson from the heading) shows the practice row under the heading', async () => {
    const open = jest.fn();
    const one = { ...chapter, title: 'Living Things', pdfFile: 'icse-3-science-01.pdf', topics: [{ name: 'Living Things' }] };
    await renderWith(one, ['Living Things'], open, false);
    fireEvent.press(screen.getByTestId('chapter-exercises-0'));
    expect(open).toHaveBeenCalledTimes(1);
  });

  test('opens before any topic is done, as soon as the questions are built', async () => {
    const open = jest.fn();
    await renderWith(chapter, [], open);
    expect(screen.getByTestId('chapter-exercises-note-0')).toHaveTextContent('Question bank · Illustrations · FAQs · Rubric');
    expect(screen.queryByText(/to unlock/)).toBeNull();
    fireEvent.press(screen.getByTestId('chapter-exercises-0'));
    expect(open).toHaveBeenCalledTimes(1);
  });

  test('shown under the heading while a chapter with several topics is collapsed, and only once', async () => {
    const open = jest.fn();
    await renderWith(chapter, [], open, false);
    expect(screen.getAllByTestId('chapter-exercises-0')).toHaveLength(1);
    expect(screen.queryByText('Topic 1: Chemical Equations')).toBeNull();
    fireEvent.press(screen.getByTestId('chapter-exercises-0'));
    expect(open).toHaveBeenCalledTimes(1);
  });

  test('an expanded chapter shows it once, after its topics', async () => {
    await renderWith(chapter, [], jest.fn(), true);
    expect(screen.getByText('Topic 1: Chemical Equations')).toBeTruthy();
    expect(screen.getAllByTestId('chapter-exercises-0')).toHaveLength(1);
  });

  test('a book chapter whose questions are not built yet says they are being prepared and does not open', async () => {
    const open = jest.fn();
    await renderWith({ ...chapter, hasExercises: undefined }, ['Chemical Equations', 'Types of Reactions'], open);
    expect(screen.getByTestId('chapter-exercises-note-0')).toHaveTextContent('Being prepared');
    fireEvent.press(screen.getByTestId('chapter-exercises-0'));
    expect(open).not.toHaveBeenCalled();
  });

  test('not shown for a teacher unit, without a textbook PDF, or while the chapter is still being written', async () => {
    await renderWith({ ...chapter, pending: true }, [], jest.fn(), false);
    expect(screen.queryByTestId('chapter-exercises-0')).toBeNull();
    await renderWith({ ...chapter, teacherUnit: true }, [], jest.fn());
    expect(screen.queryByTestId('chapter-exercises-0')).toBeNull();
    await renderWith({ ...chapter, pdfFile: undefined }, [], jest.fn());
    expect(screen.queryByTestId('chapter-exercises-0')).toBeNull();
  });
});
