#!/usr/bin/env node
/**
 * Loads CBSE Class 1 Arts and Physical Education lesson chunks into the NCERT
 * Qdrant collection (aivorah_curriculum_chunks_v1), so the Learning Path can
 * show topics and lessons for the two Class 1 chapter files
 * (data/curricula/cbse-g1-fine_arts-a1art1-chapters.json and
 * cbse-g1-physical_education-a1pe1-chapters.json).
 *
 * Source: edurev-platform's Class 1 curriculum (curriculum-audit/
 * additional-subjects-2026.json and its PE notes), saved in
 * data/cbse-class1-arts-pe-chunks.json. NCERT has no Class 1 Arts or PE
 * textbook, so every chunk carries `no_book: true`.
 *
 *   node scripts/load-cbse-class1-arts-pe.cjs           # dry run: checks only
 *   node scripts/load-cbse-class1-arts-pe.cjs --apply   # embed and upsert
 *   node scripts/load-cbse-class1-arts-pe.cjs --grade 2 --apply   # Class 2: data/cbse-class2-arts-pe-chunks.json
 *
 * --apply needs QDRANT_URL and QDRANT_API_KEY. It is safe to run again: every
 * point has a fixed id, so a re-run overwrites the same 42 points and
 * changes nothing else in the collection.
 */
const crypto = require('crypto');
const path = require('path');

const COLLECTION = 'aivorah_curriculum_chunks_v1';
const MODEL = 'Xenova/all-MiniLM-L6-v2'; // the model chunks_v1 is searched with (384-d)
const GRADE = Number((process.argv[process.argv.indexOf('--grade') + 1] || '').replace(/\D/g, '')) || 1;
if (![1, 2, 6].includes(GRADE)) throw new Error('--grade must be 1, 2 or 6');
// Class 6 Computer Science has no textbook either; its study notes load the same way.
const SUBJECTS = GRADE === 6 ? ['Computer Science'] : ['Arts', 'Physical Education and Well Being'];
const raw = require(path.join(__dirname, '..', 'data', `cbse-class${GRADE}-${GRADE === 6 ? 'computer' : 'arts-pe'}-chunks.json`));
const chunks = Array.isArray(raw) ? raw : raw.chunks;

function pointId(c) {
  const h = crypto.createHash('sha1').update(`cbse-g${GRADE}|${c.subject}|${c.topic}|${c.chunk_index}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function check() {
  const problems = [];
  const ids = new Set();
  for (const c of chunks) {
    if (c.curriculum !== 'NCERT' || c.grade !== GRADE || !SUBJECTS.includes(c.subject)) problems.push(`bad scope: ${c.subject}/${c.topic}`);
    if (!c.topic || !String(c.text || '').trim() || !/\.pdf$/.test(c.source)) problems.push(`missing field: ${c.subject}/${c.topic}`);
    const id = pointId(c);
    if (ids.has(id)) problems.push(`duplicate chunk: ${c.subject}/${c.topic}/${c.chunk_index}`);
    ids.add(id);
  }
  return problems;
}

async function main() {
  const problems = check();
  const bySubject = {};
  for (const c of chunks) ((bySubject[c.subject] ||= new Set()).add(c.topic));
  for (const [s, t] of Object.entries(bySubject)) console.log(`${s}: ${t.size} topics`);
  console.log(`${chunks.length} chunks`);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  if (!process.argv.includes('--apply')) { console.log('Dry run. Nothing written. Add --apply to load.'); return; }

  const { QDRANT_URL, QDRANT_API_KEY } = process.env;
  if (!QDRANT_URL || !QDRANT_API_KEY) throw new Error('QDRANT_URL and QDRANT_API_KEY are required with --apply');
  const { QdrantClient } = require('@qdrant/js-client-rest');
  const client = new QdrantClient({ url: QDRANT_URL, apiKey: QDRANT_API_KEY, checkCompatibility: false });

  const info = await client.getCollection(COLLECTION);
  const vectors = info.config.params.vectors;
  const named = vectors.size ? null : Object.keys(vectors)[0];
  const size = named ? vectors[named].size : vectors.size;
  if (size !== 384) throw new Error(`${COLLECTION} expects ${size}-d vectors, not 384`);

  const { pipeline } = await import('@xenova/transformers');
  const embed = await pipeline('feature-extraction', MODEL);
  const points = [];
  for (const c of chunks) {
    const out = await embed(c.text.trim(), { pooling: 'mean', normalize: true });
    const vector = Array.from(out.data);
    points.push({ id: pointId(c), vector: named ? { [named]: vector } : vector, payload: c });
  }

  // Fixed ids: a re-run overwrites the same points and touches nothing else.
  await client.upsert(COLLECTION, { wait: true, points });
  const { count } = await client.count(COLLECTION, {
    exact: true,
    filter: { must: [{ key: 'curriculum', match: { value: 'NCERT' } }, { key: 'grade', match: { value: GRADE } }, { key: 'subject', match: { any: SUBJECTS } }] },
  });
  console.log(`Loaded ${points.length} points. ${COLLECTION} now has ${count} Class ${GRADE} Arts/PE points.`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
