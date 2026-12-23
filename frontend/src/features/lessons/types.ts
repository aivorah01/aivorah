// Shapes the lesson engines send (docs/openapi.json in teaching-, content- and engines-service).
import type { MasteryState, MicroSkill } from '../assessment/types';

export type LessonKind = 'idea' | 'see_it' | 'worked' | 'less_help' | 'use_it';
export type NextAction = 'continue_lesson' | 'learn' | 'check' | 'memory_check' | 'prerequisite' | 'wait' | 'done';
export type NextUp = {
  action: NextAction; reason: string; at: string | null; prerequisiteId: string | null; askTeacher: boolean;
  lesson: { id: string; title: string; goal: string; kind: LessonKind } | null;
};
export type PathSkill = { id: string; title: string; description: string; state: MasteryState | null; lessonsDone: number; next: NextUp };
export type LessonPath = { nextId: string | null; live: boolean; asOf: string; concepts: PathSkill[] };

export type Visual =
  | { kind: 'blocks'; hundreds: number; tens: number; ones: number }
  | { kind: 'groups'; groups: number; size: number; left: number }
  | { kind: 'array'; rows: number; cols: number }
  | { kind: 'parts'; total: number; shaded: number }
  | { kind: 'equation'; text: string };
export type Practice = {
  id: string; answerType: 'number' | 'choice' | 'fraction' | 'remainder'; prompt: string; options: { id: string; text: string }[] | null;
  hintCount: number; hints: string[]; wrong: number; outcome: 'alone' | 'with_help' | 'shown' | null; solution?: string; answer?: string;
};
export type LessonStep =
  | { type: 'say'; text: string }
  | { type: 'see'; text: string; visual: Visual }
  | { type: 'example'; question: string; lines: string[]; answer: string }
  | ({ type: 'practice' } & Practice);
export type LessonSession = {
  id: string; status: 'in_progress' | 'completed'; conceptId: string; reason: string;
  lesson: { id: string; version: number; kind: LessonKind; title: string; goal: string }; steps: LessonStep[];
};
export type PracticeReply = { verdict: 'correct' | 'incorrect' | 'invalid'; message?: string; practice: Practice };
export type LessonDone = { id: string; conceptId: string; practice: { total: number; alone: number; withHelp: number; shown: number }; next: NextUp | null };
export type LessonHistory = {
  lessons: { id: string; concept: string; lesson: string; reason: string; completedAt: string; practice: { total: number; alone: number }; before: number | null; after: number | null }[];
};

export type Review = 'in_review' | 'approved' | 'rejected' | 'retired';
/** As the admin sees it: with the answers. */
export type FullStep =
  | Exclude<LessonStep, { type: 'practice' }>
  | { type: 'practice'; id: string; answerType: Practice['answerType']; prompt: string; options?: { id: string; text: string }[]; answer: string; hints: string[]; solution: string };
export type FullLesson = { id: string; version: number; conceptId: string; microSkillId: string; kind: LessonKind; title: string; goal: string; steps: FullStep[]; provenance: string; reviewStatus: Review };
export type Skill = { id: string; title: string; description: string; subject: string; grades: number[]; prerequisites: string[]; microSkills: MicroSkill[]; subConcepts?: { id: string; title: string; microSkillIds: string[] }[] };
export type Chapter = { id: string; board: string; grade: number; subject: string; title: string; source: string; sourceType: 'proposed' | 'source_extracted'; reviewStatus: Review; conceptIds: string[] };
export type NewChapter = Omit<Chapter, 'id' | 'reviewStatus'>;
export type ContentOverview = {
  content: { version: string; provenance: string; reviewStatus: 'in_review' | 'approved'; concepts: Skill[] };
  lessons: FullLesson[]; chapters: Chapter[];
  coverage: { concepts: number; withChapter: number; subConcepts?: number; objectives?: number; microSkills: number; microSkillsWithLesson: number; lessons: number; lessonsApproved: number };
};
export type Engine = {
  id: string; engineId: string; title: string; needs: string; baseUrl: string; version: string; contract: string; status: 'registered' | 'active' | 'disabled';
  health: { healthy: boolean; checkedAt: string; ms: number } | null;
};
export type EngineList = { engines: Engine[]; events: { waiting: { id: string; type: string; attempts: number; receivedAt: string }[] } };
export type LessonKpis = {
  lessons: { started: number; completed: number }; learners: number; practice: { total: number; alone: number; withHelp: number; shown: number };
  checkedAfter: number; gain: { compared: number; better: number; average: number | null }; mixUps: { compared: number; better: number }; reasons: Record<string, number>;
};
