/**
 * services/syllabusUnits.js
 * The chapters and topics a student sees for one grade + subject. Used by
 * GET /teacher/syllabus/current and by the topic totals (syllabusTopics.js),
 * so a total can never disagree with the list it counts.
 */
const supabase = require('./supabase');

// Reading a book's topics means reading all of its text chunks, which takes seconds. Books change only when a new one
// is loaded, so a list is kept for 30 minutes and shared by requests that arrive together. Empty lists and errors are not kept.
const TTL_MS = 30 * 60 * 1000;
const bookTopics = new Map();
function bookTopicsByFile(curriculum, grade, subject) {
  const { topicsByPdfFile } = require('./qdrant');
  if (process.env.NODE_ENV === 'test') return topicsByPdfFile(curriculum, grade, subject);
  const key = `${curriculum}|${grade}|${subject}`;
  const hit = bookTopics.get(key);
  if (hit && hit.until > Date.now()) return hit.promise;
  const promise = topicsByPdfFile(curriculum, grade, subject);
  const entry = { promise, until: Date.now() + TTL_MS };
  bookTopics.set(key, entry);
  const drop = () => { if (bookTopics.get(key) === entry) bookTopics.delete(key); };
  promise.then((m) => { if (!m.size) drop(); }, drop);
  return promise;
}

async function currentUnits({ grade, subject, curriculum = 'CBSE', schoolId }) {
  const { data: chapters } = await supabase
    .from('syllabus_chapters').select('id, unit_no, title')
    .match({ grade, subject, curriculum, ...(schoolId ? { school_id: schoolId } : {}) })
    .order('unit_no');
  const chapterIds = (chapters || []).map(c => c.id);
  // Include `id` (topic_resources joins on this) so the student app can
  // fetch resolved Read/Listen/Practice content for a specific topic without
  // a second round-trip to figure out which row it means.
  const { data: topics } = chapterIds.length
    ? await supabase.from('syllabus_topics').select('id, chapter_id, topic_order, name, kind, page').in('chapter_id', chapterIds).order('topic_order')
    : { data: [] };
  const byChapter = {};
  for (const t of topics || []) (byChapter[t.chapter_id] ||= []).push(t);

  const live = (chapters || []).map(c => ({
    unitNo: c.unit_no,
    title: c.title,
    topics: (byChapter[c.id] || []).map(t => ({ id: t.id, name: t.name, kind: t.kind, page: t.page })),
  }));

  // Real topic content already ingested into Qdrant, grouped by source PDF
  // file — see Bug #11 (BUGS_AND_FIXES.md): `pending` used to be computed
  // only from syllabus_topics (this Supabase table), which is empty for
  // NCERT content, so every NCERT chapter showed "Coming Soon" regardless of
  // whether real lesson content already existed in Qdrant. Also fixes the
  // follow-up: once correctly marked not-pending, a chapter still showed
  // "0 topics" because `chapter.topics` (that same empty DB table) has
  // nothing — these real Qdrant topics fill that in instead. Qdrant tags
  // NCERT content as curriculum "NCERT", not "CBSE" (the value this route
  // actually receives — same curriculum, different label between systems,
  // same class of mismatch already seen elsewhere this session) — map it
  // before querying. Grouped by PDF filename (not chapter number) — Qdrant
  // points have no reliable numeric chapter field, but every point's source
  // PDF filename is present and is the same `pdfFile` identifier
  // syllabus-map.js's chapter records already carry.
  let qdrantTopicsByPdfFile = new Map();
  try {
    qdrantTopicsByPdfFile = await bookTopicsByFile(curriculum, grade, subject);
  } catch (e) {
    console.error('[syllabus/current] Qdrant content check unavailable:', e.message);
    // Degrade to the old (DB-only) pending logic below — never breaks the screen.
  }

  // Return the book's FULL chapter list, not only the chapters that happen to
  // have generated lessons. Previously a chapter with no content simply did not
  // appear, so Class 11 Maths jumped Sets -> Trigonometric Functions and the
  // second item in the list was chapter 3 — which reads as an off-by-one bug and
  // hides half the syllabus. Chapters without lessons are returned with an empty
  // topics array and `pending: true` so the UI can show them greyed out, still
  // openable to the textbook PDF.
  let units = live;
  try {
    const syllabus = require('./syllabus-map');
    const gradeNum = parseInt(String(grade || '').replace(/\D/g, ''), 10);
    const full = syllabus.chaptersFor(gradeNum, subject);
    if (full.length) {
      // Match a live chapter to a book chapter by TITLE first, number second.
      // Grades that have not been migrated still carry the old publish() output:
      // one row per topic, all with unit_no = 1. Keying only on the number
      // collapsed every one of them onto book chapter 1 and dropped the rest —
      // Grade 6 went from 657 visible lessons to 1.
      const byTitle = new Map(live.map(u => [String(u.title || '').toLowerCase(), u]));
      const byNo = new Map();
      for (const u of live) if (!byNo.has(u.unitNo)) byNo.set(u.unitNo, u);
      const usedTitles = new Set();
      const seen = new Set();
      units = [];
      for (const ch of full) {
        // Multi-volume books repeat chapter NUMBERS across volumes — that's
        // the real "two identical accordions" case, and it always collides
        // on `chapter` too (see the 'two multi-volume book chapters sharing
        // the same real title' test below), so number alone already catches
        // it. A separate title-only dedupe used to ALSO skip any chapter
        // whose title simply repeated — but a single real primer can
        // legitimately reuse a generic section label across many genuinely
        // different chapters (S04: Grade 2 Hindi's "आनंदमयी कविता"/"Joyful
        // Poem" labels 6 different real poems) — that dropped 14 of 25 real
        // chapters. Number-based dedupe is the correct, sufficient signal.
        if (seen.has(ch.chapter)) continue;
        seen.add(ch.chapter);
        const byTitleHit = byTitle.get(String(ch.title || '').toLowerCase());
        const existing = byTitleHit || byNo.get(ch.chapter);
        if (existing) usedTitles.add(String(existing.title || '').toLowerCase());
        // Prefer the title stored on the live chapter row when it is a real
        // name. Verified titles (the Hindi catalog, for one) are written to the
        // database, but this merge was always taking the map's title — so a
        // corrected title never reached the screen. The map still supplies the
        // name whenever the database row is only a "Chapter N" placeholder.
        const liveTitle = existing && String(existing.title || '').trim();
        const useLive = liveTitle && !/^chapter\s*\d+$/i.test(liveTitle);
        const pdfFileKey = String(ch.pdfFile || '').toLowerCase();
        const qdrantTopics = qdrantTopicsByPdfFile.get(pdfFileKey) || [];
        const dbTopics = existing ? existing.topics : [];
        units.push({
          unitNo: ch.chapter,
          book: ch.book || null,
          title: useLive ? liveTitle : ch.title,
          bookPath: ch.bookPath || null,
          pdfFile: ch.noBook ? null : (ch.pdfFile || null),
          // A learning unit with no textbook PDF can still have practice, kept under its unit key (dropped below if it has none).
          ...(ch.noBook && ch.pdfFile ? { practiceFile: ch.pdfFile } : {}),
          // Such a unit whose lessons are the built sections (Class 11 Applied Mathematics) shows them, not the old loose topics.
          ...(ch.noBook && ch.useSections ? { useSections: true } : {}),
          subtopics: (ch.subtopics || []).map(s => s.title),
          // Real DB-linked topics (teacher-uploaded) take priority when they
          // exist; otherwise show the real Qdrant topics for this chapter —
          // never leave a not-pending chapter showing 0 topics.
          topics: dbTopics.length ? dbTopics : qdrantTopics,
          pending: dbTopics.length === 0 && qdrantTopics.length === 0,
        });
      }
      // Anything live but not matched above still belongs to the student — on an
      // unmigrated grade that is most of the content, so it must never be lost.
      for (const u of live) {
        if (usedTitles.has(String(u.title || '').toLowerCase())) continue;
        if (!u.topics.length) continue;             // empty legacy row, nothing to show
        // A leftover row whose title is just "Chapter 7" duplicates the book
        // chapter of that number, and the app showed both — two accordions,
        // one of them empty of meaning. Fold it into the mapped chapter instead.
        const placeholder = /^chapter\s*\d+$/i.test(String(u.title || '').trim());
        if (placeholder) {
          const host = units.find(x => x.unitNo === u.unitNo);
          if (host) {
            // u.topics is real and non-empty here (guarded above), so the
            // merged host always has real topics — never re-pend it.
            host.topics = [...(host.topics || []), ...u.topics];
            host.pending = false;
            continue;
          }
        }
        units.push({ ...u, pending: false, unmapped: true });
      }
      units.sort((a, b) => (a.unitNo || 0) - (b.unitNo || 0));
    }
  } catch (e) {
    console.error('[syllabus/current] syllabus map unavailable:', e.message);
  }

  // A unit whose sections have been built from the book shows those real sections as its topics, and a placeholder
  // "Chapter N" name gives way to the book's first section title.
  try {
    const { sectionsByPdf } = require('./curriculum/bookSections');
    // A unit with no textbook keeps the topics it has; its sections are used only when it has none (Class 7 Computer Science)
    // or when the chapter list asks for them (useSections).
    const sectionKey = (u) => u.pdfFile || (u.pending || u.useSections ? u.practiceFile : null);
    const bySection = await sectionsByPdf(subject, units.map(sectionKey).filter(Boolean));
    units = units.map((u) => {
      const key = String(sectionKey(u) || '').toLowerCase();
      const secs = bySection.get(key);
      if (!secs || !secs.length) return u;
      const placeholder = /^chapter\s*\d+$/i.test(String(u.title || '').trim());
      return {
        ...u,
        ...(placeholder ? { title: secs[0].title } : {}),
        // pdfFile: section titles repeat across units, so a lesson asks for this unit's section.
        topics: secs.map((x) => ({ name: x.title, kind: 'section', page: u.pdfFile ? x.page : null, pdfFile: key })),
        pending: false,
      };
    });
  } catch (e) {
    console.error('[syllabus/current] book sections unavailable:', e.message);
  }

  // Chapters whose end-of-chapter textbook exercises are built and published (chapter_exercises, aivorah-db 0035).
  // The flag is only added when true, so the screen shows the exercises button only where there is something to open.
  // Practice built into the RAG (aivorah_chapter_practice_v1) counts as well.
  const practiceKey = (u) => u.pdfFile || u.practiceFile;
  const pdfs = units.map(practiceKey).filter(Boolean);
  const ready = new Set();
  try {
    const { publishedAmong } = require('./chapterExercises/store');
    for (const p of await publishedAmong(pdfs)) ready.add(p);
  } catch (e) {
    console.error('[syllabus/current] chapter exercises unavailable:', e.message);
  }
  try {
    const { practiceAmong } = require('./chapterPractice/store');
    for (const p of await practiceAmong(pdfs)) ready.add(p);
  } catch (e) {
    console.error('[syllabus/current] chapter practice (RAG) unavailable:', e.message);
  }
  units = units.map((u) => {
    if (practiceKey(u) && ready.has(String(practiceKey(u)).toLowerCase())) return { ...u, hasExercises: true };
    const { practiceFile, ...rest } = u;
    return rest;
  });

  // Append a "Previous Year Papers" unit when a teacher has published one for this grade/subject.
  // The papers live in teacher_learning_paths.published_content (added via the add_papers scripts);
  // the syllabus endpoint builds book chapters from syllabus-map.js and ignores that table, so we
  // fetch the published papers unit here and append it so students see it in the standard syllabus view.
  try {
    const gradeNum = parseInt(String(grade || '').replace(/\D/g, ''), 10);
    const subjectLower = String(subject || '').toLowerCase();
    if (gradeNum && subjectLower) {
      const { data: lpRows } = await supabase
        .from('teacher_learning_paths')
        .select('published_content')
        .eq('status', 'published')
        .order('published_at', { ascending: false })
        .limit(50);
      if (Array.isArray(lpRows)) {
        for (const row of lpRows) {
          const pub = row?.published_content || {};
          const meta = pub.metadata || {};
          const lpGrade = parseInt(String(meta.grade || '').replace(/\D/g, ''), 10);
          const lpSubject = String(meta.subject || '').toLowerCase();
          if (lpGrade === gradeNum && lpSubject === subjectLower) {
            const papersUnit = (pub.units || []).find((u) => /previous year papers/i.test(u.title || ''));
            if (papersUnit && papersUnit.topics && papersUnit.topics.length) {
              units.push({
                unitNo: units.length + 1,
                title: papersUnit.title,
                topics: papersUnit.topics.map((t, i) => ({
                  id: `papers-${i}`,
                  name: t.title || 'Previous Year Paper',
                  kind: 'paper',
                  page: null,
                  content: t.content || null,
                })),
                pending: false,
                isPapersUnit: true,
              });
              break;
            }
          }
        }
      }
    }
  } catch (e) {
    console.error('[syllabus/current] previous-year papers append unavailable:', e.message);
  }

  return units;
}

module.exports = { currentUnits };
