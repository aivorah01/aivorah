// Decides what a learner should do next on each skill. Plain rules, no AI, no
// database: the same evidence always gives the same decision, and every
// decision names the evidence behind it.
//
// This engine never works out mastery. It only reads what the Assessment
// Engine reports, and says "unknown" when nothing was reported.
const VERSION = 'teaching-policy-1.0.0';
const STRONG = ['provisional_mastery', 'retained_mastery'];
const MIN_SIGNAL = 4; // fewer answers than this say nothing about what to teach
const MIN_CONFIDENCE = 0.5;
const ASK_TEACHER_AFTER = 3;

// What to try, in order, when the best lesson was just taken or is not approved.
const ORDER = {
  idea: ['idea', 'see_it', 'worked', 'less_help', 'use_it'],
  see_it: ['see_it', 'worked', 'idea', 'less_help', 'use_it'],
  worked: ['worked', 'see_it', 'less_help', 'idea', 'use_it'],
  less_help: ['less_help', 'worked', 'use_it', 'see_it', 'idea'],
  use_it: ['use_it', 'worked', 'less_help', 'see_it', 'idea'],
};
const time = (v) => new Date(v).getTime();

/** The clearest sign of what to work on, or null. Order matters: a mix-up explains the other signs. */
function weakness(m) {
  const { mastery, hypotheses = [] } = m;
  const below = new Set(mastery.below);
  const flags = new Set(mastery.flags);
  const mixUp = hypotheses.find((h) => h.confidence >= MIN_CONFIDENCE);
  if (mixUp) return { reason: 'mix_up', kind: 'see_it', lessonId: mixUp.remediation || null, mixUp: { id: mixUp.id, strength: mixUp.strength } };
  if (mastery.state === 'retention_not_confirmed') return { reason: 'memory_slipped', kind: 'less_help' };
  if (flags.has('depends_on_hints')) return { reason: 'needs_hints', kind: 'less_help' };
  if (below.has('conceptual')) return { reason: 'understanding', kind: 'idea' };
  if (below.has('accuracy')) return { reason: 'accuracy', kind: 'worked' };
  if (below.has('independence')) return { reason: 'needs_hints', kind: 'less_help' };
  if (below.has('application')) return { reason: 'using_it', kind: 'use_it' };
  if (below.has('reasoning') || flags.has('prompted_explanation')) return { reason: 'explaining', kind: 'idea' };
  return null;
}

function chooseLesson({ kind, lessonId }, lessons, taught) {
  const last = taught[0]?.lessonId;
  const exact = lessonId && lessons.find((l) => l.id === lessonId);
  if (exact && exact.id !== last) return exact;
  const inOrder = ORDER[kind].map((k) => lessons.find((l) => l.kind === k)).filter(Boolean);
  return inOrder.find((l) => l.id !== last) || inOrder[0] || null;
}

/** All that is missing is a teacher's reading of what the learner wrote. */
function waitsForTeacher({ mastery, timeline = [] }) {
  const need = mastery.missing.find((x) => x.code === 'reasoning_items')?.need;
  return !!need && mastery.missing.length === 1 && !mastery.below.length && timeline.reduce((n, t) => n + (t.written || 0), 0) >= need;
}

/**
 * concept: from the skill map. m: the Assessment Engine's report for it, or undefined.
 * taught: finished lessons on it, newest first [{ lessonId, completedAt }].
 * lessons: approved lessons for it. blocker: an earlier skill to do first, or null.
 */
function decide({ m, taught, lessons, openLesson, blocker }) {
  const out = (action, reason, more = {}) => ({ action, reason, lesson: null, ...more });
  if (openLesson) return out('continue_lesson', 'lesson_open');
  if (m?.next.code === 'continue') return out('check', 'check_open');
  if (m?.mastery.state === 'retained_mastery') return out('done', 'remembered');
  if (m?.mastery.state === 'provisional_mastery') return m.next.code === 'memory_check' ? out('memory_check', 'memory_check_due') : out('wait', 'memory_check_later', { at: m.next.at });
  if (blocker) return out('prerequisite', 'earlier_skill_first', { prerequisiteId: blocker });

  if (!m) { // lessons are ready but the Assessment Engine has no questions for this skill
    const seen = new Set(taught.map((t) => t.lessonId));
    const lesson = ORDER.idea.map((k) => lessons.find((l) => l.kind === k)).find((l) => l && !seen.has(l.id));
    return lesson ? out('learn', 'no_check_yet', { lesson }) : out('wait', 'no_check_yet');
  }

  const checks = (m.timeline || []).map((t) => time(t.completedAt));
  const lastCheck = checks.length ? Math.max(...checks) : 0;
  if (taught[0] && time(taught[0].completedAt) > lastCheck) return out('check', 'check_after_lesson');
  if (m.mastery.state === 'not_started') return out('check', 'first_check');
  if (waitsForTeacher(m)) return out('wait', 'teacher_reading');
  const weak = m.mastery.counts.items >= MIN_SIGNAL ? weakness(m) : null;
  if (!weak) return out('check', 'need_more_answers');
  const lesson = chooseLesson(weak, lessons, taught);
  if (!lesson) return out('check', 'no_lesson');
  return out('learn', weak.reason, { lesson, mixUp: weak.mixUp || null, askTeacher: taught.length >= ASK_TEACHER_AFTER });
}

/** Skills with every prerequisite before the skill that needs it. */
function inOrder(concepts) {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const out = [];
  const seen = new Set();
  const visit = (c) => {
    if (seen.has(c.id)) return;
    seen.add(c.id);
    for (const p of c.prerequisites) if (byId.has(p)) visit(byId.get(p));
    out.push(c);
  };
  concepts.forEach(visit);
  return out;
}

/** The whole path. An earlier skill holds the next one back only while there is something to do on it. */
function plan({ concepts, reports, taught, lessons, openLessons }) {
  const decisions = new Map();
  const ordered = inOrder(concepts);
  for (const c of ordered) {
    const blocker = c.prerequisites.find((p) => {
      const d = decisions.get(p);
      return d && !STRONG.includes(reports.get(p)?.mastery.state) && !['wait', 'done'].includes(d.action);
    }) || null;
    decisions.set(c.id, decide({
      m: reports.get(c.id), blocker, taught: taught.filter((t) => t.conceptId === c.id),
      lessons: lessons.filter((l) => l.conceptId === c.id), openLesson: openLessons.has(c.id),
    }));
  }
  const first = (...actions) => ordered.find((c) => actions.includes(decisions.get(c.id).action))?.id;
  return { ordered, decisions, nextId: first('continue_lesson') || first('memory_check') || first('learn', 'check') || null };
}

module.exports = { VERSION, decide, plan, inOrder };
