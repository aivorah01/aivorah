const { getOnThisDay } = require('./onThisDay');
const { within, gradeNumber, gradeBand, fallbackChallenge, fallbackGKFact } = require('./fastReply');
const { complete } = require('./aiText');
const { localDate } = require('../current-affairs/services/content');

// GET /world/daily: On This Day (Wikipedia) + Fun Challenge (AI) per grade.
//
// Speed: students used to wait 13-19 s (and often got a 500) because every
// grade's content was generated on its first request of the day, by three AI
// calls, and the cache lived only in memory — lost each time Render put the
// service to sleep. Now:
//   - On This Day comes from Wikipedia (one ~0.6 s request per day, all grades);
//   - only the Fun Challenge uses the AI, and a request never waits for it more
//     than FAST_REPLY_MS — a ready-made puzzle is sent instead (partial: true)
//     while the AI finishes in the background and fills the cache;
//   - prewarmWorldDaily() prepares every grade when the service starts;
//   - one AI request writes the puzzles of a whole band of grades (4 requests
//     for all 15 grades, not 15), because the AI allows only 100 a day per model
//     and every restart prepares them again.
// Current affairs moved to the Current Affairs tab (aivorah-current-affairs-
// service), so this endpoint no longer generates them (currentAffairs: []).

const cache = {};    // `${date}_${grade}` -> full data
const pending = {};  // `${date}_${band}` -> in-flight puzzles of that band
const askAgainAt = {}; // `${date}_${band}` -> time of the next try, so a failing AI is not asked by every visitor
const RETRY_AFTER_MS = 10 * 60 * 1000;

// Today in India as a local Date: the server's clock is UTC, so the page kept
// yesterday's date and events until 5:30 in the morning.
function indiaToday(now = new Date()) {
  return new Date(`${localDate(now)}T12:00:00`);
}

function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// ── Grade → age mapping for age-appropriate content ─────────────────
const GRADE_INFO = {
  'Nursery': { age: '3-4', tone: 'tiny words, one idea, animals, colours and shapes' },
  'LKG': { age: '4-5', tone: 'tiny words, one idea, animals, colours and counting to 10' },
  'UKG': { age: '5-6', tone: 'very simple words, counting, shapes and everyday things' },
  'Grade 1': { age: '6-7',  tone: 'very simple, short sentences, familiar topics like animals and colors' },
  'Grade 2': { age: '7-8',  tone: 'simple language, relatable everyday examples' },
  'Grade 3': { age: '8-9',  tone: 'curious explorers, fun facts, vivid descriptions, exciting tone' },
  'Grade 4': { age: '9-10', tone: 'more detail, comparisons, slightly complex ideas' },
  'Grade 5': { age: '10-11', tone: 'deeper explanations, cause-and-effect, broader world view' },
  'Grade 6': { age: '11-12', tone: 'analytical thinking, global awareness, scientific reasoning' },
  'Grade 7': { age: '12-13', tone: 'critical thinking, connecting concepts across subjects' },
  'Grade 8': { age: '13-14', tone: 'mature reasoning, real-world applications, nuanced understanding' },
  'Grade 9': { age: '14-15', tone: 'advanced concepts, current global issues, research-style' },
  'Grade 10': { age: '15-16', tone: 'exam-level rigor, structured analytical reasoning, board/IGCSE-appropriate depth' },
  'Grade 11': { age: '16-17', tone: 'pre-university complexity, genuine critical analysis, IB DP / Std XI depth — never simplify to primary-school level' },
  'Grade 12': { age: '17-18', tone: 'university-preparatory, sophisticated cross-disciplinary reasoning, IB DP / Std XII depth — never simplify to primary-school level' },
};
const ALL_GRADES = Object.keys(GRADE_INFO);

function gradeInfo(grade) {
  return GRADE_INFO[grade] || GRADE_INFO['Grade 3'];
}

// ── Fun Challenge difficulty guidance per grade band ─────────────────
function challengeDifficultyHint(grade) {
  const n = parseInt(String(grade).replace(/\D/g, ''), 10);
  if (!Number.isFinite(n) || n <= 2) return 'Keep it to single-digit counting or simple shape/pattern recognition.';
  if (n <= 5)  return 'A short logic or basic-math puzzle a curious primary-schooler can solve with a bit of thought — not trivial single-step arithmetic.';
  if (n <= 8)  return 'A genuine multi-step logic, ratio, or pattern puzzle requiring real reasoning, not a one-line sum.';
  return 'A genuinely challenging puzzle requiring multi-step reasoning, real-world application, or subject-level thinking appropriate for a pre-university student — nothing that would look out of place in a competition/olympiad warm-up.';
}

function parseJSONObject(raw) {
  const clean = String(raw || '').replace(/```json\n?/g, '').replace(/```/g, '').trim();
  const match = clean.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('No JSON in response');
  return JSON.parse(match[0]);
}

// The page shows words only, so a puzzle about "the picture" can't be answered.
const NEEDS_PICTURE = /\b(pictures?|images?|photos?|drawings?|diagrams?|figures?|shown|look at (this|these|the)|(see|given) (below|above|here))\b/i;

const gradesOf = (band) => ALL_GRADES.filter((g) => gradeBand(g) === band);

// One puzzle for each grade: { 'Grade 3': { question, answer }, ... }. A grade
// the AI left out or got wrong is simply missing.
async function generateChallenges(grades) {
  const lines = grades.map((g) => `- "${g}" (age ${gradeInfo(g).age}): ${gradeInfo(g).tone}. ${challengeDifficultyHint(g)}`);
  const raw = await complete([{
    role: 'user',
    content: `You are Ms. Zara, a warm teacher. Write ONE thinking question with its answer for EACH of these grades:
${lines.join('\n')}
Every grade gets a different question. The children see only your words: never refer to a picture, a drawing or anything shown. Do not mention any age or grade in a question. Make sure each answer is correct.
Respond ONLY with JSON, one entry per grade: {"challenges":[{"grade":"${grades[0]}","question":"...","answer":"..."}]}`,
  }], { temperature: 0.7, maxTokens: 400 + 250 * grades.length });
  const found = {};
  for (const c of parseJSONObject(raw).challenges || []) {
    if (grades.includes(c?.grade) && c.question && c.answer && !NEEDS_PICTURE.test(c.question)) found[c.grade] = { question: String(c.question), answer: String(c.answer) };
  }
  if (!Object.keys(found).length) throw new Error('No usable challenge in the AI reply');
  return found;
}

function assemble(grade, date, onThisDay, funChallenge, partial) {
  const month = date.toLocaleString('en-US', { month: 'long' });
  return {
    date: `${month} ${date.getDate()}`,
    grade,
    onThisDay,
    gkFact: { title: 'Did You Know?', ...fallbackGKFact(date) },
    currentAffairs: [],
    funChallenge,
    ...(partial ? { partial: true } : {}),
  };
}

// "Class 6" or an unknown grade gets the content of a known one.
function knownGrade(grade) {
  if (GRADE_INFO[grade]) return grade;
  const named = `Grade ${gradeNumber(grade)}`;
  return GRADE_INFO[named] ? named : 'Grade 3';
}

// Prepares every grade of the band that has no content yet, with one AI
// request shared by all requests for that band while it runs.
function generateBand(band, date) {
  const key = `${todayKey(date)}_${band}`;
  if (!pending[key]) {
    const grades = gradesOf(band).filter((g) => !cache[`${todayKey(date)}_${g}`]);
    if (!grades.length || askAgainAt[key] > Date.now()) return Promise.resolve();
    askAgainAt[key] = Date.now() + RETRY_AFTER_MS;
    pending[key] = Promise.all([getOnThisDay(date), generateChallenges(grades)])
      .then(([onThisDay, challenges]) => {
        for (const [grade, challenge] of Object.entries(challenges)) {
          cache[`${todayKey(date)}_${grade}`] = assemble(grade, date, onThisDay, challenge, false);
        }
      })
      .finally(() => { delete pending[key]; });
  }
  return pending[key];
}

async function getWorldDaily(askedGrade, { now = indiaToday(), fastReplyMs } = {}) {
  const grade = knownGrade(askedGrade);
  const key = `${todayKey(now)}_${grade}`;
  if (cache[key]) return cache[key];

  const result = await within(generateBand(gradeBand(grade), now), fastReplyMs);
  if (cache[key]) return cache[key];
  if (result.error) console.warn(`[world/daily] AI challenge failed for ${grade}:`, result.error.message);

  // AI slow or failed: answer now with real On This Day + a ready-made puzzle.
  const onThisDay = await getOnThisDay(now).catch(() => []);
  return assemble(grade, now, onThisDay, fallbackChallenge(grade, now), true);
}

// Prepare today's content for every grade, a few at a time, so the first
// students of the day (or after a restart) get it instantly.
async function prewarmWorldDaily({ grades = ALL_GRADES, concurrency = 2, now = indiaToday() } = {}) {
  const queue = [...new Set(grades.filter((g) => !cache[`${todayKey(now)}_${g}`]).map(gradeBand))];
  const worker = async () => {
    while (queue.length) {
      const band = queue.shift();
      try { await generateBand(band, now); } catch (e) { console.warn(`[world/daily] prewarm ${band}:`, e.message); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
}

function __reset() {
  for (const store of [cache, askAgainAt]) for (const k of Object.keys(store)) delete store[k];
}

module.exports = { getWorldDaily, prewarmWorldDaily, ALL_GRADES, indiaToday, __reset };
