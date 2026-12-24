// Shapes of the practice results (backend/assessment-service/docs/openapi.json).
import type { Mastery, MasteryState } from '../assessment/types';

export type Outcome = 'rightAlone' | 'rightWithHelp' | 'rightUnknown' | 'wrong';
export type PracticeCounts = { answers: number } & Record<Outcome, number>;
export type PracticeLevel = 'strong' | 'growing' | 'needs_practice' | 'not_enough';

/** The five parts of a result, from practice tests and Skill Checks. Null: no answer measured it yet. */
export type Measures = Pick<Mastery, 'scores' | 'below'>;

type Grouped = { students: number; measures: Measures };
/** other: the topic is not in the syllabus list. skill_check: the skills of the Skill Checks. */
export type ChapterResult = Grouped & { kind: 'chapter' | 'other' | 'skill_check'; chapter: string | null; chapterNo: number | null; grade: string | null; topics: string[] };
export type SubjectResult = Grouped & { subject: string; chapters: ChapterResult[] };
export type ClassResult = Grouped & { grade: string | null; section: string | null; tested: number; subjects: SubjectResult[] };
/** The same results by class, subject and chapter. Empty in a parent's list: classes are not compared for parents. */
export type Groups = { subjects: SubjectResult[]; classes: ClassResult[]; chaptersComplete: boolean };

export type PracticeRow = {
  id: string; name: string; grade: string | null; section: string | null;
  tests: number; lastAt: string | null; counts: PracticeCounts;
  topics: { topic: string; subject: string; level: PracticeLevel }[];
  checks: { conceptId: string; title: string; state: MasteryState }[];
  measures: Measures;
};
export type PracticeAnswer = {
  question: string; type: 'mcq' | 'fill_blank' | 'spoken' | null; options: string[];
  answer: string; firstAnswer: string; correctAnswer: string; outcome: Outcome;
  attempts: number | null; hintShown: boolean | null; hint: string; reasoning: string; feedback: string;
};
export type PracticeTest = {
  id: string; at: string; score: number; correct: number; total: number; seconds: number;
  counts: PracticeCounts; scores: Measures['scores']; questions: PracticeAnswer[];
};
export type PracticeTopic = {
  topic: string; chapter: string | null; subject: string; grade: string; level: PracticeLevel; counts: PracticeCounts; measures: Measures;
  total: number; lastAt: string; tests: PracticeTest[];
};
export type PracticeList = Groups & { learners: PracticeRow[] };
export type PracticeDetail = Groups & {
  learner: { id: string; name: string; grade: string | null; section: string | null };
  counts: PracticeCounts; limited: boolean; measures: Measures; topics: PracticeTopic[];
};
