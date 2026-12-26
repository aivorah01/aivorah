// Shapes returned by aivorah-learning-paths-service GET /chapter-exercises/:pdfFile
// (the questions printed at the end of a textbook chapter, as the book prints them).
export type ExerciseType = 'mcq' | 'true_false' | 'fill_blank' | 'match' | 'short' | 'long' | 'activity';
export type Labelled = { label: string; text: string };

export type ExerciseQuestion = {
  number: string;
  text: string;
  type: ExerciseType;
  options?: Labelled[];
  parts?: Labelled[];
  table?: { headers: string[]; rows: string[][] };
  page?: number;
  hasFigure?: boolean;
};

export type ExerciseSection = {
  heading: string;
  instructions?: string;
  page?: number;
  questions: ExerciseQuestion[];
};

export type Verdict = 'correct' | 'partly' | 'not_yet' | 'unchecked';
export type SavedAnswer = { answer: string; verdict: Verdict; feedback: string | null };

export type ChapterExercises = {
  pdfFile: string;
  curriculum: string;
  grade: number;
  subject: string;
  chapterNo: number;
  chapterTitle: string | null;
  pageFrom: number | null;
  pageTo: number | null;
  // true when the unit has no textbook, so the questions are Aivorah's own.
  noBook?: boolean;
  // true when the book's exercises are given in simpler words (all Class 7 and 8 books kept with the code, and the CBSE handbook of Class 6 Computer Science).
  reworded?: boolean;
  sections: ExerciseSection[];
  // From the RAG (aivorah_chapter_practice_v1); empty / null until built for the chapter.
  illustrations?: Illustration[];
  faqs?: Faq[];
  rubric?: Rubric | null;
  answers: Record<string, SavedAnswer>;
};

// A worked / solved example printed in the chapter.
export type Illustration = { title: string; problem: string; steps: string[]; answer: string; page?: number };
export type Faq = { question: string; answer: string };
export type RubricCriterion = { criterion: string; excellent: string; good: string; developing: string; beginning: string };
export type Rubric = { criteria: RubricCriterion[]; byType?: Partial<Record<'mcq' | 'short' | 'long' | 'activity', string>> };

export type ChapterExercisesParams = {
  pdfFile: string;
  subject: string;
  grade: string;
  curriculum: string;
  chapterNo?: number;
  chapterTitle?: string;
};
