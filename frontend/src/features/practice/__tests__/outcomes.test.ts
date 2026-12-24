import fs from 'fs';
import path from 'path';
import { countOutcomes, helpUsed, outcomeOf } from '../outcomes';

// The page and the server must sort an answer the same way. The server's file
// is outside this app's modules, so it is read and run on its own.
const server: any = {};
new Function('module', 'require', fs.readFileSync(path.join(__dirname, '../../../../../backend/assessment-service/domain/practice.js'), 'utf8'))({ set exports(e: any) { Object.assign(server, e); } }, () => ({ DIMENSIONS: [] }));

const answers = [
  { isCorrect: true, attempts: 1, hintShown: false }, { isCorrect: true, attempts: 1, hintShown: true }, { isCorrect: true, attempts: 2, hintShown: true },
  { isCorrect: true, attempts: 2, hintShown: false }, { isCorrect: true }, { isCorrect: true, attempts: 1, hintShown: false, checked: false },
  { isCorrect: false, attempts: 2, hintShown: true }, { isCorrect: false }, { isCorrect: true, type: 'spoken' }, { isCorrect: false, type: 'spoken' },
];

test('the page and the server give every answer the same result', () => {
  expect(answers.map(outcomeOf)).toEqual(answers.map(server.outcomeOf));
  expect(countOutcomes(answers)).toEqual(server.countOutcomes(answers));
});
test('how it was answered, in words', () => {
  expect(answers.slice(0, 5).map(helpUsed)).toEqual(['On your own.', 'Right with a hint.', 'Right on try 2, with a hint.', 'Right on try 2.', '']);
});
