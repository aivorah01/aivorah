/**
 * routes/syllabus.js
 * Read-only syllabus/topic-resource endpoints the STUDENT Learning Path flow
 * depends on.
 *
 * Extracted from ai-mentor/server/routes/syllabusImport.js — the teacher-
 * authoring endpoints (POST /extract-batch, /extract, /publish, GET
 * /extraction/:jobId) deliberately stayed behind in the monolith. Those
 * belong to the "Manage Syllabus" teacher-side upload/review/publish
 * workflow, a separate concern from what students read here, and pull in
 * multer file uploads, the syllabus-extraction job queue, and job handlers
 * as extra dependencies this service doesn't need.
 */
const express = require('express');
const router  = express.Router();
const supabase = require('../services/supabase');
const { currentUnits } = require('../services/syllabusUnits');

// ── GET /teacher/syllabus/current ─────────────────────────────────────────
router.get('/current', async (req, res) => {
  const { grade, subject, curriculum, schoolId } = req.query;
  const { ibPypUnits } = require('../services/ibPyp');
  const ibUnits = ibPypUnits(curriculum, grade, subject);
  if (ibUnits) return res.json({ units: ibUnits });
  res.json({ units: await currentUnits({ grade, subject, curriculum, schoolId }) });
});

// Helper: normalize a paper title to a filename (spaces → underscores).
function paperTitleToFilename(title) {
  return String(title || '').replace(/\s+/g, '_').trim();
}

const PAPERS_REPO_RAW = 'https://raw.githubusercontent.com/aivorah01/indian-curriculum-papers/main/';

// Helper: construct the PDF URL for a paper from the indian-curriculum-papers repo.
// Works even when grade/subject are missing by parsing them from the paper title.
function constructPaperPdfUrl(paperTitle, curriculum, gradeNum, subjectLower) {
  const board = (curriculum || 'CBSE').toUpperCase();
  const titleStr = paperTitleToFilename(paperTitle);

  // If grade/subject weren't passed in, try to parse them from the paper title.
  // Paper titles often look like "2019-20_English_Sample_2019-20" or "Class-9_English_Term1".
  let g = gradeNum;
  let s = subjectLower;

  if (!g || !s) {
    const classMatch = titleStr.match(/(?:class[_-]?)?(\d{1,2})/i);
    if (classMatch) g = parseInt(classMatch[1], 10);

    // Common subject names in paper titles.
    const subjectMap = {
      english: 'English', mathematics: 'Mathematics', math: 'Mathematics', maths: 'Mathematics',
      science: 'Science', social: 'Social-Science', 'social-science': 'Social-Science',
      hindi: 'Hindi', sanskrit: 'Sanskrit', computer: 'Computer-Applications',
      'computer-applications': 'Computer-Applications',
    };
    const lowerTitle = titleStr.toLowerCase();
    for (const [key, val] of Object.entries(subjectMap)) {
      if (lowerTitle.includes(key)) { s = val.toLowerCase(); break; }
    }
  }

  if (!g || !s) {
    // Fallback: put the file under a generic path. The frontend can still open the PDF.
    return `https://raw.githubusercontent.com/aivorah01/indian-curriculum-papers/main/${board}/${titleStr}.pdf`;
  }

  const gradePadded = String(g).padStart(2, '0');
  const subjectTitle = s.charAt(0).toUpperCase() + s.slice(1);
  const fileName = `${titleStr}.pdf`;
  return `https://raw.githubusercontent.com/aivorah01/indian-curriculum-papers/main/${board}/Class-${gradePadded}/${subjectTitle}/${fileName}`;
}

// Helper: resolve a Previous Year Paper resource from the published learning path.
// Returns a BOOK_REFERENCE resource with the PDF URL, or null if not found.
// Searches ALL published learning paths (not just grade/subject match) so it
// works even when the frontend doesn't pass grade/subject query params.
async function resolvePaperResource(paperIndex, topicId, grade, subject, curriculum) {
  const gradeNum = parseInt(String(grade || '').replace(/\D/g, ''), 10);
  const subjectLower = String(subject || '').toLowerCase();

  try {
    const { data: lpRows } = await supabase
      .from('teacher_learning_paths')
      .select('published_content')
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(50);

    if (!Array.isArray(lpRows)) return null;

    for (const row of lpRows) {
      const pub = row?.published_content || {};
      const meta = pub.metadata || {};
      const lpGrade = parseInt(String(meta.grade || '').replace(/\D/g, ''), 10);
      const lpSubject = String(meta.subject || '').toLowerCase();

      // Prefer the learning path that matches the student's grade/subject,
      // but fall back to any papers unit if grade/subject weren't provided.
      const matches = (!gradeNum || lpGrade === gradeNum) && (!subjectLower || lpSubject === subjectLower);
      if (!matches) continue;

      const papersUnit = (pub.units || []).find((u) => /previous year papers/i.test(u.title || ''));
      if (papersUnit && papersUnit.topics && papersUnit.topics[paperIndex]) {
        const paper = papersUnit.topics[paperIndex];
        const paperTitle = paper.title || 'Previous Year Paper';

        // Check if the paper content already has a PDF URL.
        const pdfUrlFromContent = (paper.content && (paper.content.pdfUrl || paper.content.pdf_url || paper.content.fileUrl || paper.content.file_url)) || null;

        // Otherwise, construct the PDF URL from the indian-curriculum-papers repo.
        // Every paper stores its real place in the papers repo (content.paperPath, e.g.
        // "CBSE/Class-9/School-Papers/2015-16/Mathematics_Worksheet_QP.pdf"). Guessing from the title pointed many
        // papers at files that don't exist (404 in the preview), so the guess is only a last resort.
        const paperPath = paper.content && typeof paper.content.paperPath === 'string' ? paper.content.paperPath.replace(/^\/+/, '') : '';
        const pdfUrl = pdfUrlFromContent
          || (paperPath ? PAPERS_REPO_RAW + paperPath.split('/').map(encodeURIComponent).join('/') : null)
          || constructPaperPdfUrl(paperTitle, curriculum, gradeNum || lpGrade, subjectLower || lpSubject);

        return {
          id: `${topicId}:BOOK_REFERENCE`,
          topicId,
          resourceType: 'BOOK_REFERENCE',
          status: 'READY',
          sourceTier: 'OFFICIAL_BOOK',
          source: 'Previous Year Paper',
          payload: { pdfUrl },
        };
      }
    }
  } catch (e) {
    console.error('[resolvePaperResource] error:', e.message);
  }

  return null;
}

// ── GET /teacher/syllabus/topic/:topicId/resources ────────────────────────
// Resolves all 8 resource types for one DB-backed topic — reuses the same
// resourceResolver.js the CurriculumProvider layer already uses, so this is
// exactly what a student would see, not a separate parallel read path.
//
// PAPER TOPICS: topics with id `papers-N` are Previous Year Papers appended
// by /current. They have no row in topic_resources, so resolveAllResources()
// would return COMING_SOON for everything. Here we intercept them and return
// a BOOK_REFERENCE with the PDF URL from the indian-curriculum-papers repo.
router.get('/topic/:topicId/resources', async (req, res) => {
  try {
    const topicId = req.params.topicId;
    const paperMatch = /^papers-(\d+)$/.exec(topicId);

    if (paperMatch) {
      const paperIndex = parseInt(paperMatch[1], 10);
      const { grade, subject, curriculum = 'CBSE' } = req.query;

      // Resolve the paper content from the published learning path.
      const paperResource = await resolvePaperResource(paperIndex, topicId, grade, subject, curriculum);
      if (paperResource) {
        return res.json({ ok: true, topicId, resources: [paperResource] });
      }
    }

    const { resolveAllResources } = require('../services/curriculum/resourceResolver');
    const resources = await resolveAllResources({ topicId });
    res.json({ ok: true, topicId, resources });
  } catch (err) {
    console.error('[syllabus/topic/resources] error:', err.message);
    res.status(500).json({ error: 'Could not resolve topic resources.' });
  }
});

// ── GET /teacher/syllabus/topic-by-name/resources ─────────────────────────
// Same shape as /topic/:topicId/resources, but for a topic that has no
// syllabus_topics DB row — resolved by name straight from Qdrant. See
// Bug #8 (BUGS_AND_FIXES.md): the Dashboard's "Continue Learning" card used
// to fall back to the deprecated VideoLesson screen for any topic without a
// curated syllabusRegistry.ts entry (which currently only covers Grade 6) —
// this lets a real topic like "Ability Beyond Disability" (Grade 9 English,
// Qdrant-only) reach the current Learn/AI Tutor/Ask Aivorah/Practice flow.
// The rich lesson is built by a free-tier LLM. When that is rate-limited a call can wait for minutes, which left
// the Learn tab on a spinner. So: (1) only the first opener of a topic waits, briefly, while one shared generation
// finishes in the background and caches; (2) after repeated failures the LLM is treated as down for a few minutes
// and only already-saved rich lessons are served; (3) a failed topic backs off so quota isn't burned.
const ENRICH_WAIT_MS = Number(process.env.ENRICH_WAIT_MS) || 5000;
const ENRICH_RETRY_AFTER_MS = 5 * 60 * 1000;
const LLM_DOWN_MS = 3 * 60 * 1000;
const LLM_STRIKES_TO_TRIP = 3;
const enrichInflight = new Map();
const enrichFailedAt = new Map();
let llmStrikes = 0;
let llmDownUntil = 0;

const strike = () => {
  llmStrikes += 1;
  if (llmStrikes >= LLM_STRIKES_TO_TRIP) { llmDownUntil = Date.now() + LLM_DOWN_MS; llmStrikes = 0; }
};

async function cachedOnly(args) {
  const { getCachedEnrichment } = require('../services/curriculum/enrichment');
  if (typeof getCachedEnrichment !== 'function') return null;
  const row = await getCachedEnrichment(args);
  return row ? { whatYoullLearn: row.structured_content?.whatYoullLearn || [], blocks: row.structured_content?.blocks || [], contentType: row.content_type, pdfPage: row.structured_content?.pdfPage, listenScript: row.structured_content?.listenScript, mathTutor: row.structured_content?.mathTutor } : null;
}

function enrichWithinBudget(key, args, generate) {
  if (Date.now() < llmDownUntil) return cachedOnly(args).catch(() => null);
  const failedAt = enrichFailedAt.get(key);
  if (failedAt && Date.now() - failedAt < ENRICH_RETRY_AFTER_MS) return cachedOnly(args).catch(() => null);

  let entry = enrichInflight.get(key);
  if (entry && entry.timedOut) return Promise.resolve(null); // still generating for an earlier opener: don't make this student wait too
  if (!entry) {
    entry = { timedOut: false };
    entry.promise = Promise.resolve()
      .then(generate)
      .then(
        (r) => { if (r) { llmStrikes = 0; enrichFailedAt.delete(key); } else { enrichFailedAt.set(key, Date.now()); strike(); } return r; },
        (e) => { enrichFailedAt.set(key, Date.now()); strike(); throw e; },
      )
      .finally(() => enrichInflight.delete(key));
    enrichInflight.set(key, entry);
    entry.promise.catch(() => {});
  }
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(() => { entry.timedOut = true; strike(); resolve(null); }, ENRICH_WAIT_MS); });
  return Promise.race([entry.promise, timeout]).finally(() => clearTimeout(timer));
}

router.__resetEnrichState = () => { enrichInflight.clear(); enrichFailedAt.clear(); llmStrikes = 0; llmDownUntil = 0; };

router.get('/topic-by-name/resources', async (req, res) => {
  try {
    const { curriculum, grade, subject, topic } = req.query;
    // Optional: the unit's book file, for a topic name that repeats across units.
    const pdfFile = /^[a-z0-9]+\.pdf$/i.test(String(req.query.pdf || '')) ? String(req.query.pdf).toLowerCase() : undefined;
    if (!curriculum || !grade || !subject || !topic) {
      return res.status(400).json({ error: 'curriculum, grade, subject and topic are required.' });
    }
    // IB PYP Class 3 and Class 5 lessons are written ahead of time and kept with the code: no database, no live AI.
    const ibLesson = require('../services/ibPyp').ibPypLesson(curriculum, grade, subject, topic, pdfFile);
    if (ibLesson) {
      const topicId = `ib-pyp:${grade}:${subject}:${topic}`;
      return res.json({ ok: true, resources: [{
        id: `${topicId}:AI_EXPLANATION`, topicId, resourceType: 'AI_EXPLANATION', status: 'READY',
        sourceTier: 'ORIGINAL_AI', source: 'Aivorah lesson', payload: ibLesson,
      }] });
    }
    const { resolveResourcesByTopicName } = require('../services/curriculum/resourceResolver');
    const resources = await resolveResourcesByTopicName({ curriculum, grade, subject, topic, pdfFile });

    // AI enrichment pilot (Learn tab left-side structured content). Kept
    // OUTSIDE resolveResourcesByTopicName() on purpose — that function's own
    // unit tests mock services/qdrant.js only and must keep passing
    // unmodified; this is an additive merge onto the AI_EXPLANATION payload,
    // wrapped so any failure (LLM down, Groq quota, bad JSON, Supabase
    // hiccup) leaves the existing raw intro/body pass-through exactly as it
    // was before this pilot — the Learn tab never breaks or goes blank.
    let explanation = resources.find((r) => r.resourceType === 'AI_EXPLANATION');

    let bookSection = null;
    // ICSE lessons come from ICSE material only — never a CBSE book section that shares the topic's name.
    const { isLessonBoard } = require('../services/curriculumName');
    const board = isLessonBoard(curriculum);
    try {
      const { sectionByTitle } = require('../services/curriculum/bookSections');
      if (!board) bookSection = await sectionByTitle(grade, subject, topic, pdfFile);
    } catch (e) {
      console.error('[syllabus/topic-by-name/resources] book section error:', e.message);
    }
    // A unit with no textbook (CBSE Class 1 Arts and PE) has lessons but no book to open beside them.
    if (bookSection && require('../services/syllabus-map').isNoBookPdf(bookSection.pdfFile)) bookSection = { ...bookSection, pdfFile: undefined };
    if (bookSection) {
      const base = { intro: bookSection.learn?.whatYoullLearn?.[0] || bookSection.section, body: [], pdfFile: bookSection.pdfFile };
      if (!explanation) {
        explanation = { resourceType: 'AI_EXPLANATION', status: 'READY', payload: base };
        resources.push(explanation);
      } else {
        explanation.status = 'READY';
        explanation.payload = { ...base, ...(explanation.payload || {}), pdfFile: bookSection.pdfFile };
      }
    }
    // The book's stored path goes with the lesson, so the app opens the right PDF even when the folder is not the
    // subject's name (Class 3 "The World Around Us" books are in evs/, Arts in physical_education/).
    if (explanation?.payload?.pdfFile && !explanation.payload.bookPath && !explanation.payload.bookUrl) {
      const bookPath = require('../services/syllabus-map').bookPathFor(explanation.payload.pdfFile);
      if (bookPath) explanation.payload = { ...explanation.payload, bookPath };
    }

    // Section content built ahead of time (Learn, Listen with visuals, quiz) for non-Maths units. When it exists the
    // lesson never waits on a live LLM: only an already-saved topic lesson may take priority over it.
    let unitContent = bookSection && !/math/i.test(subject) ? bookSection : null;
    if (!unitContent && explanation?.payload?.pdfFile && !/math/i.test(subject)) {
      try {
        const { unitContentForTopic } = require('../services/curriculum/unitContentSections');
        unitContent = await unitContentForTopic(explanation.payload.pdfFile, topic);
      } catch (e) {
        console.error('[syllabus/topic-by-name/resources] unit content error:', e.message);
      }
    }

    // ICSE topic our study material doesn't cover: the AI writes the lesson from its own knowledge.
    // It is READY only once that lesson exists; until then it stays Coming soon (generation keeps going in the background).
    let knowledgeOnly = false;
    if (board && explanation && explanation.status !== 'READY') {
      knowledgeOnly = true;
      Object.assign(explanation, { status: 'READY', sourceTier: 'ORIGINAL_AI', source: 'AI lesson', payload: { intro: '', body: [] } });
    }

    if (explanation && explanation.status === 'READY') {
      try {
        const { getOrGenerateEnrichment, getCachedEnrichment } = require('../services/curriculum/enrichment');
        const enrichArgs = { curriculum, grade, subject, topic };
        const enriched = unitContent || bookSection
          ? await getCachedEnrichment(enrichArgs)
          : await enrichWithinBudget(
            `${curriculum}|${grade}|${subject}|${topic}`,
            enrichArgs,
            () => getOrGenerateEnrichment(enrichArgs),
          );
        if (enriched) {
          explanation.payload = {
            ...explanation.payload,
            whatYoullLearn: enriched.whatYoullLearn,
            blocks: enriched.blocks,
            contentType: enriched.contentType,
            // Page the book viewer should open at (the app reads payload.pdfPage; defaults to page 1 when absent).
            ...(enriched.pdfPage ? { pdfPage: enriched.pdfPage } : {}),
            // Spoken narration for the Listen tab: [{ card, heading, text }] (card = index of the visual card it explains, or null).
            ...(Array.isArray(enriched.listenScript) && enriched.listenScript.length ? { listenScript: enriched.listenScript } : {}),
            ...(Array.isArray(enriched.mathTutor?.examples) && enriched.mathTutor.examples.length ? { mathTutor: enriched.mathTutor } : {}),
          };
        }
      } catch (enrichErr) {
        console.error('[syllabus/topic-by-name/resources] enrichment error:', enrichErr.message);
      }
    }
    if (knowledgeOnly && !(Array.isArray(explanation.payload?.blocks) && explanation.payload.blocks.length)) {
      Object.assign(explanation, { status: 'COMING_SOON', sourceTier: 'PLACEHOLDER', source: null, payload: null });
    }

    if (explanation && explanation.payload && unitContent) {
      const p = explanation.payload;
      explanation.payload = {
        ...p,
        ...(!(Array.isArray(p.blocks) && p.blocks.length) && unitContent.learn?.blocks?.length
          ? (() => {
            const { learnWithVisuals } = require('../services/curriculum/unitContentSections');
            const learn = learnWithVisuals(unitContent.learn, unitContent.listen);
            return { whatYoullLearn: learn.whatYoullLearn, blocks: learn.blocks };
          })() : {}),
        ...(!(Array.isArray(p.listenScript) && p.listenScript.length) && unitContent.listen.length ? { listenScript: unitContent.listen } : {}),
        ...(unitContent.quiz.length ? { practiceQuiz: unitContent.quiz } : {}),
        ...(p.pdfPage ? {} : { pdfPage: unitContent.pdfPage }),
        section: unitContent.section,
        lang: unitContent.lang,
      };
    }

    if (explanation && explanation.payload && bookSection && /math/i.test(subject)) {
      const p = explanation.payload;
      explanation.payload = {
        ...p,
        ...(!(Array.isArray(p.blocks) && p.blocks.length) ? { whatYoullLearn: bookSection.learn.whatYoullLearn, blocks: bookSection.learn.blocks } : {}),
        mathTutor: p.mathTutor || bookSection.mathTutor,
        pdfPage: p.pdfPage || bookSection.pdfPage,
        section: bookSection.section,
      };
    }

    // Maths AI Tutor: a topic without its own tutor gets its unit's best-matching section tutor.
    if (!board && explanation && explanation.payload && /math/i.test(subject) && !explanation.payload.mathTutor) {
      try {
        const { mathTutorForTopic } = require('../services/curriculum/mathTutorSections');
        const tutor = await mathTutorForTopic(explanation.payload.pdfFile, topic);
        if (tutor && Array.isArray(tutor.examples) && tutor.examples.length) {
          const { pdfPage, ...mathTutor } = tutor;
          explanation.payload = { ...explanation.payload, mathTutor, ...(explanation.payload.pdfPage ? {} : { pdfPage }) };
        }
      } catch (tutorErr) {
        console.error('[syllabus/topic-by-name/resources] math tutor error:', tutorErr.message);
      }
    }

    // CBSE: every picture the textbook has on this section's pages (scripts/add-section-pictures.cjs) is shown in the
    // lesson, even when a saved AI lesson's blocks were used instead of the section's own Learn blocks. A lesson with no
    // blocks gets them as `figures`, the Learn tab's picture gallery.
    if (!board && explanation && explanation.payload) {
      const { isBookPicture, placeBookPictures } = require('../services/curriculum/bookPictures');
      const fromSection = [
        ...((unitContent && unitContent.learn && unitContent.learn.blocks) || []),
        ...((bookSection && bookSection.learn && bookSection.learn.blocks) || []),
      ].filter(isBookPicture);
      const fromTutor = (explanation.payload.mathTutor && Array.isArray(explanation.payload.mathTutor.bookImages)
        ? explanation.payload.mathTutor.bookImages : [])
        .filter((pic) => pic && pic.url).map((pic) => ({ type: 'image', url: pic.url, caption: pic.caption || '' }));
      const pictures = [...fromSection, ...fromTutor];
      if (pictures.length) {
        const p = explanation.payload;
        const blocks = Array.isArray(p.blocks) ? p.blocks : [];
        if (blocks.length) {
          explanation.payload = { ...p, blocks: placeBookPictures(blocks, pictures) };
        } else if (!(Array.isArray(p.figures) && p.figures.length)) {
          const seen = new Set();
          const figures = pictures.filter((b) => !seen.has(b.url) && seen.add(b.url)).map((b) => ({ url: b.url, caption: b.caption }));
          explanation.payload = { ...p, figures };
        }
      }
    }

    // CBSE: the detailed explanation of the topic goes under the picture it belongs to.
    if (!board && bookSection && explanation?.payload?.blocks?.length) {
      const { placeDetails } = require('../services/curriculum/sectionDetails');
      const details = bookSection.learn?.details || bookSection.mathTutor?.details;
      explanation.payload = { ...explanation.payload, blocks: placeDetails(explanation.payload.blocks, details) };
    }

    // ICSE has no official textbook PDF: "View in Book" opens the chapter's study-book page at this topic's section.
    if (board && explanation && explanation.status === 'READY' && explanation.payload) {
      const { topicPlace } = require('../services/icseBooks');
      const place = topicPlace(grade, subject, topic);
      // ISC science chapters with an open (CC BY) textbook chapter in storage show that PDF instead, from its first page.
      let openBook = null;
      if (place) {
        try {
          const { openBookFor } = require('../services/iscOpenBooks');
          openBook = await openBookFor(grade, place.book.subject, place.chapter.chapter);
        } catch (e) {
          console.error('[syllabus/topic-by-name/resources] open book error:', e.message);
        }
      }
      if (openBook) {
        explanation.payload = { ...explanation.payload, ...openBook, pdfPage: 1 };
      } else if (place) {
        const proto = String(req.get('x-forwarded-proto') || req.protocol).split(',')[0];
        const query = new URLSearchParams({ grade, subject: place.book.subject, chapter: String(place.chapter.chapter) });
        explanation.payload = {
          ...explanation.payload,
          bookUrl: `${proto}://${req.get('host')}${req.servicePrefix || ''}/icse/book?${query}`,
          bookTitle: `${place.book.subject} · ICSE study book`,
          pdfPage: place.index,
        };
      }
      // Pictures, the CBSE way: the open book's own figures that fit this topic go between the Learn text (and so
      // onto Listen's "See It" board below), each with its CC BY credit. ISC chapters use their own OpenStax
      // chapters; ICSE Class 6-10 Physics, Chemistry and Biology look through the whole book.
      // A short lesson with no blocks yet (only its introduction) gets them as `figures`, the Learn tab's picture
      // gallery, and on the Listen board below.
      const blocks = Array.isArray(explanation.payload.blocks) ? explanation.payload.blocks : [];
      if (place && !blocks.some((b) => b && b.type === 'image') && !(Array.isArray(explanation.payload.figures) && explanation.payload.figures.length)) {
        try {
          const { figureBlocksFor } = require('../services/iscBookFigures');
          const figures = await figureBlocksFor(grade, place.book.subject, place.chapter.chapter, topic, explanation.payload, 3, place.chapter.title);
          if (figures.length && blocks.length) {
            const { learnWithVisuals } = require('../services/curriculum/unitContentSections');
            const learn = learnWithVisuals({ whatYoullLearn: explanation.payload.whatYoullLearn, blocks },
              figures.map((f) => ({ visual: { kind: 'image', url: f.url, caption: f.caption } })));
            explanation.payload = { ...explanation.payload, blocks: learn.blocks };
          } else if (figures.length) {
            explanation.payload = { ...explanation.payload, figures: figures.map((f) => ({ url: f.url, caption: f.caption })) };
          }
        } catch (e) {
          console.error('[syllabus/topic-by-name/resources] book figures error:', e.message);
        }
      }
    }

    // ICSE Listen, the CBSE way: without a saved script, the lesson's own blocks are read line by line by the
    // Narrator, following the study-book section, with the lesson's tables and diagrams on the "See It" board.
    if (board && explanation && explanation.status === 'READY' && explanation.payload
      && !(Array.isArray(explanation.payload.listenScript) && explanation.payload.listenScript.length)) {
      try {
        const { boardListenScript } = require('../services/curriculum/boardListenScript');
        const p = explanation.payload;
        const listenScript = boardListenScript(p, { subject, page: p.bookUrl ? p.pdfPage : undefined });
        // A lesson's gallery pictures (no blocks to carry them) go on the board, one per scene that has no visual yet.
        const pictures = (Array.isArray(p.figures) ? p.figures : []).map((f) => ({ kind: 'image', url: f.url, caption: f.caption }));
        for (const scene of listenScript) if (!scene.visual && pictures.length) scene.visual = pictures.shift();
        if (listenScript.length) explanation.payload = { ...p, listenScript };
      } catch (e) {
        console.error('[syllabus/topic-by-name/resources] listen script error:', e.message);
      }
    }

    res.json({ ok: true, resources });
  } catch (err) {
    console.error('[syllabus/topic-by-name/resources] error:', err.message);
    res.status(500).json({ error: 'Could not resolve topic resources.' });
  }
});

module.exports = router;
module.exports.resolvePaperResource = resolvePaperResource;
