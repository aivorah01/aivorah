import { Platform } from 'react-native';
import type { Question } from './types';

// Play a sound effect (web only)
export function playSound(name: 'gold' | 'silver' | 'bronze') {
  if (Platform.OS !== 'web') return;
  try {
    const audio = new Audio(`/sounds/${name}.wav`);
    audio.volume = 0.6;
    audio.play().catch(() => {});
  } catch {}
}

const plain = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

// Every question has a hint. Some textbook and teacher questions come without
// one, and some hints say the answer itself; those get a small clue instead.
export function hintFor(q: Pick<Question, 'type' | 'options' | 'correct' | 'hint'>): string {
  const answer = q.type === 'mcq' ? q.options[q.correct as number] ?? '' : String(q.correct ?? '');
  const own = String(q.hint ?? '').trim();
  if (own && !(plain(answer) && ` ${plain(own)} `.includes(` ${plain(answer)} `))) return own;
  if (q.type === 'mcq') {
    const wrong = q.options.filter((_, i) => i !== q.correct);
    return wrong.length >= 2 ? `It is not "${wrong[wrong.length - 1]}". Look at the other choices again.` : 'Read the question once more and look for the important words.';
  }
  const word = answer.trim();
  if (/^\d+$/.test(word)) return `The answer is a number with ${word.length} digit${word.length === 1 ? '' : 's'}.`;
  const words = word.split(/\s+/).filter(Boolean);
  if (!words.length || Array.from(word).length < 3) return 'Read the sentence once more and look for the important words.';
  return `It starts with "${Array.from(word)[0]}" and has ${words.length > 1 ? `${words.length} words` : `${Array.from(word).length} letters`}.`;
}

export const sameAnswer = (a: unknown, b: unknown) => !!plain(a) && plain(a) === plain(b);

export function normalizeQuizQuestions(rawQs: any[]): Question[] {
  return cleanQuestions(rawQs).map((q) => ({ ...q, hint: hintFor(q) }));
}

function cleanQuestions(rawQs: any[]): Question[] {
  return (rawQs || []).map((q: any) => {
    // Fill-blank answers are free-text strings (e.g. "happily") — never coerce
    // them to an MCQ index, or the reveal shows "Answer: 0". Only MCQ answers
    // get letter/index normalization.
    if (q.type === 'fill_blank') {
      return {
        ...q,
        question: q.question || '',
        options: [],
        correct: typeof q.correct === 'string' ? q.correct.trim() : String(q.correct ?? ''),
      };
    }
    let opts: string[] = Array.isArray(q.options) ? q.options.map((o: any) => typeof o === 'string' ? o : (o?.label || String(o || ''))) : [];
    let correct = typeof q.correct === 'number' ? q.correct : 0;
    if (typeof q.correct === 'string') {
      const LETTER_MAP: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };
      correct = LETTER_MAP[q.correct.toUpperCase()] ?? 0;
    }

    if (opts.length === 6 || opts.length === 8) {
      const allEvenLetters = opts.every((opt, i) => {
        if (i % 2 !== 0) return true;
        const s = String(opt || '').trim();
        return /^[A-Da-d0-4][.)\]]?$/.test(s) || /^\[[A-Da-d0-4]\]$/.test(s);
      });
      if (allEvenLetters) {
        const extracted = [];
        for (let i = 1; i < opts.length; i += 2) {
          extracted.push(opts[i]);
        }
        opts = extracted;
        if (correct >= opts.length) correct = Math.floor(correct / 2);
      }
    }

    // Strip an option-letter prefix ONLY when it's a real prefix with a
    // delimiter — "A) ", "B.", "(C)", "[D]", "2." — NEVER a bare leading
    // character. The old regex stripped any leading A–D/0–4, which corrupted
    // real options ("Borrow"→"orrow") and numeric answers ("25"→"5").
    const cleaned = opts.map(opt => String(opt || '')
      .replace(/^\s*(?:\[[A-Da-d0-4]\]|\([A-Da-d0-4]\)|[A-Da-d0-4][.)\-:])\s*/, '')
      .trim()).filter(Boolean);

    return {
      ...q,
      type: 'mcq',
      question: q.question || '',
      options: cleaned.length > 0 ? cleaned : opts,
      correct: Math.min(Math.max(0, correct), Math.max(0, (cleaned.length || opts.length) - 1)),
    };
  });
}

// Every practice test ends with one spoken question: the student explains the
// topic in their own words. Added after the generated / teacher questions.
export function withSpokenQuestion(list: Question[], topic: string): Question[] {
  if (list.some((q) => q.type === 'spoken')) return list;
  return [...list, {
    type: 'spoken',
    question: `Explain "${topic}" in your own words. What did you learn?`,
    options: [],
    correct: '',
    hint: 'Talk about the main ideas: what happened or how it works, and why it matters.',
    explanation: '',
  }];
}

export const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
export const MIN_SPOKEN_WORDS = 3;
