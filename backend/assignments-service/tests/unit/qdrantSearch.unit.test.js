const { QdrantClient } = jest.requireActual('@qdrant/js-client-rest');

process.env.QDRANT_URL = process.env.QDRANT_URL || 'http://localhost:6333';
const { client, searchContent, searchGrounding } = require('../../services/qdrant');

const VECTOR = new Array(384).fill(0.1);
const point = { id: 'p1', score: 0.7, payload: { text: 'A formula starts with =.' } };

const filterOf = (call) => Object.fromEntries(call[1].filter.must.map((m) => [m.key, m.match.value]));

afterEach(() => jest.restoreAllMocks());

test('the installed Qdrant client has the method that the search uses', () => {
  expect(typeof QdrantClient.prototype.query).toBe('function');
});

test('searchContent returns the list of points', async () => {
  const query = jest.spyOn(client, 'query').mockResolvedValue({ points: [point] });
  const found = await searchContent({ vector: VECTOR, curriculum: 'NCERT', grade: 7, subject: 'Science', limit: 3 });
  expect(found).toEqual([point]);
  expect(query.mock.calls[0][1]).toMatchObject({ query: VECTOR, limit: 3, with_payload: true });
});

test('a CBSE request reads the books stored under NCERT, same grade and subject', async () => {
  const query = jest.spyOn(client, 'query').mockImplementation(async (_collection, request) => {
    const tags = Object.fromEntries(request.filter.must.map((m) => [m.key, m.match.value]));
    return { points: tags.curriculum === 'NCERT' ? [point] : [] };
  });
  const { chunks } = await searchGrounding({ vector: VECTOR, curriculum: 'CBSE', grade: 'Grade 7', subject: 'Computer Science' });
  expect(chunks).toEqual([point]);
  const last = query.mock.calls[query.mock.calls.length - 1];
  expect(last[0]).toBe('aivorah_curriculum_chunks_v1');
  expect(filterOf(last)).toMatchObject({ curriculum: 'NCERT', grade: 7, subject: 'Computer Science' });
});

test('an unknown chapter name still finds the same subject in an NCERT request', async () => {
  jest.spyOn(client, 'query').mockImplementation(async (_collection, request) => {
    const tags = Object.fromEntries(request.filter.must.map((m) => [m.key, m.match.value]));
    return { points: tags.topic ? [] : [point] };
  });
  const { source } = await searchGrounding({ vector: VECTOR, curriculum: 'NCERT', grade: '7', subject: 'Science', topic: 'My own chapter' });
  expect(source).toMatchObject({ curriculum: 'NCERT', grade: 7, subject: 'Science' });
});

test('sameSubject never searches without the subject', async () => {
  const query = jest.spyOn(client, 'query').mockResolvedValue({ points: [] });
  const found = await searchGrounding({ vector: VECTOR, curriculum: 'CBSE', grade: 'Grade 7', subject: 'Science', topic: 'Heat', sameSubject: true });
  expect(found).toEqual({ chunks: [], source: null });
  expect(query).toHaveBeenCalled();
  for (const call of query.mock.calls) expect(filterOf(call).subject).toBe('Science');

  query.mockClear();
  await searchGrounding({ vector: VECTOR, curriculum: 'CBSE', grade: 'Grade 7', sameSubject: true });
  expect(query).not.toHaveBeenCalled();
});
