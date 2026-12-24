// Shapes of the practice results (backend/assessment-service/docs/openapi.json).
export type Outcome = 'rightAlone' | 'rightWithHelp' | 'rightUnknown' | 'wrong';
export type PracticeCounts = { answers: number } & Record<Outcome, number>;
export type PracticeLevel = 'strong' | 'growing' | 'needs_practice' | 'not_enough';

export type PracticeRow = {
  id: string; name: string; grade: string | null; section: string | null;
  tests: number; lastAt: string | null; counts: PracticeCounts;
  topics: { topic: string; subject: string; level: PracticeLevel }[];
};
export type PracticeAnswer = {
  question: string; type: 'mcq' | 'fill_blank' | 'spoken' | null; options: string[];
  answer: string; firstAnswer: string; correctAnswer: string; outcome: Outcome;
  attempts: number | null; hintShown: boolean | null; hint: string; reasoning: string; feedback: string;
};
export type PracticeTest = {
  id: string; at: string; score: number; correct: number; total: number; seconds: number;
  counts: PracticeCounts; questions: PracticeAnswer[];
};
export type PracticeTopic = {
  topic: string; subject: string; grade: string; level: PracticeLevel; counts: PracticeCounts;
  total: number; lastAt: string; tests: PracticeTest[];
};
export type PracticeDetail = {
  learner: { id: string; name: string; grade: string | null; section: string | null };
  counts: PracticeCounts; limited: boolean; topics: PracticeTopic[];
};
