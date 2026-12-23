// The words the pages use for what the Teaching Engine decides.
import { showDate } from '../assessment/words';
import type { LessonKind, NextUp } from './types';

export const KIND: Record<LessonKind, string> = {
  idea: 'The idea', see_it: 'See it', worked: 'Step by step', less_help: 'Try with fewer hints', use_it: 'Use it',
};

/** For the student: why this comes next. Kind, and never a label for a mistake. */
export function whyNext(next: NextUp, titleOf: (id: string) => string): string {
  switch (next.reason) {
    case 'lesson_open': return 'You have a lesson open. Carry on where you stopped.';
    case 'check_open': return 'You have a check open. Carry on where you stopped.';
    case 'first_check': return 'Start with a short check, so we can find the right lesson for you.';
    case 'need_more_answers': return 'We need a few more answers to know what helps you most.';
    case 'no_lesson': return 'Do one more check to get stronger.';
    case 'check_after_lesson': return 'You finished a lesson. Now show what you can do on your own.';
    case 'mix_up': return 'Some answers show this part is tricky. This lesson makes it clear' + (next.lesson?.kind === 'see_it' ? ' with pictures.' : '.');
    case 'understanding': return 'This lesson shows what the idea really means.';
    case 'accuracy': return 'This lesson goes through it step by step.';
    case 'needs_hints': return 'You can do it with hints. This lesson helps you do it on your own.';
    case 'using_it': return 'This lesson helps you use the skill in stories.';
    case 'explaining': return 'This lesson helps you say why it works.';
    case 'memory_slipped': return 'Some of this has slipped, and that happens to everyone. This will bring it back.';
    case 'memory_check_due': return 'See if you still remember this skill.';
    case 'memory_check_later': return `Well done! Your memory check opens on ${showDate(next.at)}.`;
    case 'remembered': return 'You still remember this well. Nothing more to do here.';
    case 'teacher_reading': return 'Your teacher is going to read what you wrote. You can go on with the next skill.';
    case 'earlier_skill_first': return `First finish: ${titleOf(next.prerequisiteId || '')}.`;
    case 'no_check_yet': return next.lesson ? 'Learn this skill with a short lesson.' : 'You have done all the lessons for this skill.';
    default: return next.lesson?.goal || '';
  }
}
export const ACTION: Partial<Record<NextUp['action'], string>> = {
  continue_lesson: 'Continue lesson', learn: 'Start lesson', check: 'Go to Skill Check', memory_check: 'Go to memory check',
};

/** For adults: why the lesson was given. */
export const REASON: Record<string, string> = {
  mix_up: 'a possible mix-up', understanding: 'understanding the idea', accuracy: 'getting it right', needs_hints: 'needing hints', using_it: 'using it in stories',
  explaining: 'explaining why', memory_slipped: 'remembering it', no_check_yet: 'learning it for the first time',
};
