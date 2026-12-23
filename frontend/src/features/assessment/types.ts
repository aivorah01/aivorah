// Shapes the Assessment Engine sends (backend/assessment-service/docs/openapi.json).
export type MasteryState =
  | 'not_started' | 'insufficient_evidence' | 'developing'
  | 'provisional_mastery' | 'retained_mastery' | 'retention_not_confirmed';
export type Dimension = 'conceptual' | 'accuracy' | 'independence' | 'application' | 'reasoning';
export type Purpose = 'diagnostic' | 'check' | 'retention';
export type ItemType = 'integer' | 'decimal' | 'fraction' | 'mcq' | 'division' | 'unit' | 'explain';

export type Mastery = {
  state: MasteryState;
  provisional: boolean;
  overall: number | null;
  scores: Record<Dimension, number | null>;
  sufficient: boolean;
  missing: { code: string; have: number; need: number }[];
  below: Dimension[];
  flags: string[];
  counts: { items: number; sessions: number };
  retention: { score: number; passed: boolean; at: string; items: number } | null;
  retentionDueAt: string | null;
  retentionDue: boolean;
  configVersion: string;
};
export type NextStep = { code: 'first_check' | 'next_check' | 'memory_check' | 'continue' | 'wait' | 'done'; purpose: Purpose | null; at?: string | null };
export type ConceptStatus = {
  id: string; title: string; description: string; subject: string;
  mastery: Mastery; next: NextStep; openSessionId: string | null;
  available?: boolean; // false: old results only, a check cannot start
};

export type CheckItem = {
  itemId: string; type: ItemType; prompt: string;
  options: { id: string; text: string }[] | null; hintCount: number; hints: string[];
};
export type CheckResponse = {
  itemId: string; verdict: 'correct' | 'partial' | 'incorrect' | 'skipped' | 'written';
  answer: string | null; hintsUsed: number;
  feedback: { message: string; question: string | null; solution: string };
  followUp: string | null;
};
export type InvalidAnswer = { itemId: string; verdict: 'invalid'; message: string };
export type CheckSession = {
  id: string; status: 'in_progress' | 'completed'; purpose: Purpose; title: string; hintsAllowed: boolean;
  concept: { id: string; title: string }; items: CheckItem[]; responses: CheckResponse[];
};
export type CheckResult = {
  sessionId: string; purpose: Purpose; concept: { id: string; title: string };
  marks: { correct: number; total: number }; mastery: Mastery; next: NextStep;
};

export type LearnerRow = {
  id: string; name: string; grade: string | null; section: string | null;
  results: { conceptId: string; state: MasteryState; memoryCheckAt: string | null }[];
};
export type LearnerList = { concepts: { id: string; title: string }[]; learners: LearnerRow[] };
export type Hypothesis = { id: string; title: string; confidence: number; strength: 'possible' | 'likely'; followUp: string; questions: number };
export type TimelineEntry = {
  sessionId: string; purpose: Purpose; title: string; completedAt: string;
  correct: number; total: number; withHints: number; written: number;
};
export type LearnerConcept = ConceptStatus & { hypotheses: Hypothesis[]; timeline: TimelineEntry[] };
export type LearnerDetail = { learner: Omit<LearnerRow, 'results'>; concepts: LearnerConcept[] };

export type Review = {
  id: string; learner: { id: string; name: string }; concept: string; question: string; solution: string;
  answer: string; followUpAnswer: string | null; prompted: boolean; answeredAt: string;
  suggestion: {
    status: string; score: number | null; reason: string | null; evidence: unknown[];
    misconception: { id: string; title: string; confidence: number } | null;
  } | null;
};
export type ReviewScore = 0 | 0.5 | 1 | null;

export type ReviewStatus = 'in_review' | 'approved' | 'rejected' | 'retired';
export type BankItem = {
  itemId: string; version: number; conceptId: string; microSkillId: string; type: ItemType; dimension: string;
  unfamiliar: boolean; difficulty: number; prompt: string; options: { id: string; text: string }[] | null;
  answer: Record<string, any>; hints: string[]; misconceptions: Record<string, string>; solution: string;
  provenance: string; reviewStatus: ReviewStatus; reviewedAt: string | null;
};
export type MicroSkill = { id: string; title: string; objectives?: { id: string; text: string }[] };
export type Bank = { concepts: { id: string; title: string; microSkills: MicroSkill[] }[]; items: BankItem[] };
export type Library = {
  content: any;
  misconceptions: any;
  rubrics: any;
  blueprints: any;
  masteryConfig: any;
};
export type Kpis = {
  answers: { total: number; correct: number; withHints: number };
  checks: { started: number; completed: number };
  learners: number;
  states: Partial<Record<MasteryState, number>>;
  memoryChecks: { due: number; done: number; passed: number };
  explanations: { total: number; notJudged: number; fallback: number; teacherRead: number };
  agreement: { compared: number; same: number; computerHigher: number; computerLower: number };
  misconceptions: { checked: number; confirmed: number };
  readerMs: { p50: number | null; p95: number | null; p99: number | null };
  aiReadings: { total: number; busy: number; tokens: Tokens };
  cost: { usd: number | null }; // null: not known
  byConcept: (Split & { conceptId: string; title: string; withHints: number; judged: number; strong: number })[];
  byGrade: (Split & { grade: string })[];
  byPurpose: (Split & { purpose: Purpose })[];
};
type Split = { learners: number; answers: number; correct: number };
export type Tokens = { input: number; output: number };

export type Share = { count: number; outOf: number; rate: number | null };
export type BenchmarkRun = {
  ranOn: string; note?: string; model: string; cases: number; notAnswered: number; accuracy: Share;
  outcomes: { found: number; namedAnother: number; missed: number; falseAlarm: number; rightlyNone: number };
  misconceptions: { precision: Share; recall: Share; f1: number | null };
  abstention: { abstained: Share | null; judgedWhenItShouldNot: Share; abstainedWhenItCouldJudge: Share };
  confusion: Record<string, Record<string, number>> | null;
  latencyMs: { p50: number; p95: number; p99: number | null } | null; tokens: Tokens | null; costUsd: number | null;
};
export type Benchmark = {
  benchmark: string; provenance: string; runs: BenchmarkRun[]; reader: string[];
  gate: { approved: { model: string; approvedBy?: string; approvedOn?: string }[]; note: string };
  mastery: {
    config: string; note: string;
    afterChecks: {
      checks: number; falseMastery: Share; falseFailure: Share; notEnoughEvidence: Share;
      kinds: { id: string; title: string; hasSkill: boolean; students: number; strong: number; notYet: number; notEnough: number }[];
    }[];
    memoryCheck: { stillKnowsButFailed: Share; forgotButPassed: Share };
  };
};
