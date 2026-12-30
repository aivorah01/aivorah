// AI Teacher: a spoken practice question for a non-arithmetic topic. The
// model writes candidates; each is validated, then answered again by the model
// WITHOUT the key, and only a question it answers the same way is used.
// Answers are short (1-4 words) so a spoken reply can be checked.
const { callWithFallback } = require('../llm/fallback');
const { parseJSON, withTimeout, clip, GenerationError } = require('../practiceFollowup/topicSkill');
const { buildSolvePrompt, verifiedOnly } = require('../practiceFollowup/questionAi');
const { normalize } = require('../practiceFollowup/text');
const { checkOutputSafety } = require('./safety');

async function generateQuestion({ topic, grade, language, lessonText, avoid = [] }, deps = {}) {
  const call = deps.callModel || ((p, temperature) => callWithFallback(p, { json: true, temperature }));
  const hi = language === 'hi';
  const prompt = `You are a school teacher. Write 3 NEW short-answer questions on "${topic.title}" (${topic.subject}, ${grade || ''}) that a student can answer OUT LOUD in 1-4 words. ${hi ? 'Write them in Hindi using Devanagari script.' : 'Write them in simple English.'} Reply with JSON only.
${lessonText ? `Use only facts from this curriculum text:\n"""\n${clip(lessonText, 3000)}\n"""` : 'Use only well-known facts a student of this grade learns.'}
Every question must be about "${topic.title}" itself, not another topic.
Do not ask any of these again: ${avoid.slice(0, 15).map((q) => `"${clip(q, 120)}"`).join('; ') || 'none'}
Return {"questions":[{"question":"...","answers":["the answer","an accepted variant"],"explanation":"one sentence why"}]}`;
  const raw = parseJSON(await withTimeout(Promise.resolve(call(prompt, 0.5)), deps.timeoutMs || 45000));
  const seen = new Set(avoid.map((q) => normalize(q)));
  const candidates = (Array.isArray(raw?.questions) ? raw.questions : []).map((q) => {
    const question = clip(q?.question, 300);
    const answers = (Array.isArray(q?.answers) ? q.answers : [q?.answers]).map((a) => clip(a, 60)).filter((a) => a && a.split(/\s+/).length <= 4).slice(0, 3);
    if (!question || !answers.length || seen.has(normalize(question)) || !checkOutputSafety(`${question} ${answers.join(' ')}`)) return null;
    return { type: 'fill_blank', question, answers, explanation: clip(q?.explanation, 300) || '' };
  }).filter(Boolean);
  if (!candidates.length) throw new GenerationError('no valid question');
  const solved = parseJSON(await withTimeout(Promise.resolve(call(buildSolvePrompt({ grade, subject: topic.subject, topic: topic.title, lessonText }, candidates), 0)), deps.timeoutMs || 45000));
  const ok = verifiedOnly(candidates, solved);
  if (!ok.length) throw new GenerationError('no question passed the answer check');
  const q = ok[0];
  return { prompt: q.question, answers: q.answers, accept: [], explanation: q.explanation, answerFormat: 'text' };
}

// Curriculum lesson text + images for a topic, from the same index the
// Learning Paths lesson screen reads. null when unavailable (never invented).
async function curriculumContent(topic, deps = {}) {
  // Syllabus topics, and a Learning Paths page's own topic (looked up by its title).
  if (!topic?.key && !topic?.page) return null;
  const board = topic.curriculum || 'CBSE';
  const gradeLabel = `Grade ${topic.grade}`;
  const { resolveTopicContent } = deps.qdrant || require('../qdrant');
  const limited = (p) => {
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(() => resolve(null), deps.timeoutMs || 8000); });
    return Promise.race([Promise.resolve(p).catch(() => null), late]).finally(() => clearTimeout(timer));
  };
  // Both names are looked up together, so a slow first answer leaves time for the second.
  const names = [...new Set([topic.title, topic.chapterTitle].filter(Boolean))];
  // The lesson the page itself shows comes first: it is stored under the page's own title,
  // which for most books starts with the section number.
  const numbered = topic.section ? `${topic.section} ${topic.title}` : null;
  const lessonTitles = [topic.lessonTitle, numbered, numbered && `${numbered}?`, topic.title].filter(Boolean);
  const [lesson, ...found] = await Promise.all([
    limited(Promise.resolve().then(() => (deps.lesson || require('../curriculum/lessonText')).lessonByTitle(gradeLabel, topic.subject, lessonTitles))),
    ...names.map((name) => limited(resolveTopicContent(board, gradeLabel, topic.subject, name))),
  ]);
  if (lesson) return { text: lesson.text, images: lesson.images.slice(0, 6).map((im) => ({ url: im.url, caption: clip(im.caption, 140) })), source: null };
  const c = found.find(Boolean) || await limited(closestPassages(topic, board, gradeLabel, deps));
  if (!c) return null;
  const text = [c.intro, ...(Array.isArray(c.body) ? c.body : [])].filter((x) => typeof x === 'string').join('\n').trim();
  const images = (Array.isArray(c.images) ? c.images : []).filter((im) => im && /^https:\/\//.test(im.url || '')).slice(0, 6)
    .map((im) => ({ url: im.url, caption: clip(im.caption || im.description || '', 140) }));
  return text || images.length ? { text, images, source: c.sourceReference || null } : null;
}

// The book often files a lesson under a slightly different name than the page
// shows. Then the nearest passages of the same class and subject are used, but
// only when they are clearly about this topic.
const CLOSE_ENOUGH = 0.5;
async function closestPassages(topic, curriculum, grade, deps = {}) {
  const { retrieveCurriculumContext } = deps.rag || require('../../../ai-coach-service/services/rag');
  const question = [topic.title, topic.chapterTitle].filter(Boolean).join(' - ');
  const found = await retrieveCurriculumContext({ question, curriculum, grade, subject: topic.subject, maxSources: 5 });
  if (!found?.context || !(found.sources || []).some((s) => s.score >= CLOSE_ENOUGH)) return null;
  return { intro: found.context, body: [], images: found.images || [], sourceReference: null };
}

module.exports = { generateQuestion, curriculumContent };
