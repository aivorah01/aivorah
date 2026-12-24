// A practice test in My Learning Paths, for a class that has no Skill Checks
// (Grade 9): the student uses a hint, a second try and gets one wrong; the
// parent, the teacher and the school then see exactly that.
import { test, expect } from '@playwright/test';
import people from './people.cjs';
import { PEOPLE, sql, open } from './helpers.js';

const { older, olderParent, teacher, otherTeacher, schoolAdmin } = PEOPLE;
const API = `http://localhost:${people.ports.api}`;
const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) : null);

const QUESTIONS = [
  { type: 'mcq', part: 'using', question: 'What is the degree of 4x² + 3x + 1?', options: ['1', '2', '3', '4'], correct: 1, hint: 'Look for the highest power of x.', explanation: 'The highest power of x is 2.' },
  { type: 'mcq', part: 'understanding', question: 'Which one is a polynomial?', options: ['x + 1/x', '√x + 2', 'x² - 5', '1/x²'], correct: 2, hint: 'Powers must be whole numbers.', explanation: 'All its powers are whole numbers.' },
  { type: 'mcq', question: 'What is p(0) for p(x) = 5x + 7?', options: ['0', '5', '7', '12'], correct: 2, hint: '', explanation: 'Put 0 for x.' },
  { type: 'mcq', part: 'understanding', question: 'How many zeroes can a linear polynomial have?', options: ['None', 'One', 'Two', 'Three'], correct: 1, hint: 'Think of a straight line crossing the x-axis.', explanation: 'A line crosses once.' },
  { type: 'fill_blank', question: 'A polynomial with two terms is called a ____.', correct: 'binomial', hint: '', explanation: 'Bi means two.' },
];
const json = (route, body) => route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });

/** The parts of the website this test does not start get a plain answer; saving a test is real. */
async function openStudent(browser) {
  const page = await open(browser, older, 'about:blank');
  // No microphone here: the page then offers typing.
  await page.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  const on = (path, answer) => page.context().route(path, (route) => (route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } }) : answer(route)));
  await on('**/user/sync', (r) => json(r, { id: older.id, name: older.name, email: older.email, role: 'student', roles: ['student'], grade: older.grade, section: older.section, curriculum: 'CBSE', schoolId: older.schoolId, onboardingComplete: true }));
  await on('**/ibpyp/quiz', (r) => json(r, { questions: QUESTIONS }));
  await on('**/ibpyp/explain-wrong', (r) => json(r, { explanation: 'A straight line crosses the x-axis one time.' }));
  await on('**/ibpyp/evaluate-explanation', (r) => json(r, { score: 8, outOf: 10, passed: true, verdict: 'good', covered: ['terms'], missing: [], mistakes: [], feedback: 'You explained the terms well.' }));
  await on('**/assignments/validate-fill-blank', (r) => { const b = r.request().postDataJSON(); return json(r, { correct: b.studentAnswer === b.correctAnswer }); });
  await on(/\/student\/(track-attempt|[^/]+\/attempts)/, async (r) => {
    const at = new URL(r.request().url());
    const res = await fetch(`${API}/leaderboard/student${at.pathname.split('/student')[1]}${at.search}`, { method: r.request().method(), headers: { 'Content-Type': 'application/json' }, body: r.request().postData() || undefined });
    return r.fulfill({ status: res.status, body: await res.text(), headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' } });
  });
  await page.goto(`/quiz?topic=Polynomials&subject=Mathematics&grade=${encodeURIComponent('Grade 9')}&curriculum=CBSE`);
  return page;
}

test('a Grade 9 practice test is measured, and the adults see it', async ({ browser }) => {
  await test.step('the student takes the test with a hint, a second try and a wrong answer', async () => {
    const page = await openStudent(browser);
    await page.getByTestId('practice-take-test').click();
    const option = (q, o) => page.getByTestId(`option-${q}-${o}`).click();
    await option(0, 1); // right alone
    await page.getByTestId('show-hint-1').click();
    await expect(page.getByTestId('hint-1')).toContainText('Powers must be whole numbers.');
    await shot(page, 'student-hint');
    await option(1, 2); // right with a hint
    await page.getByTestId('show-hint-2').click(); // this question came without a hint
    await expect(page.getByTestId('hint-2')).toContainText('It is not "12".');
    await option(2, 1);
    await expect(page.getByTestId('option-2-2')).toBeEnabled();
    await option(2, 2); // right on the second try
    await option(3, 0);
    await expect(page.getByTestId('hint-3')).toBeVisible();
    await option(3, 2); // wrong twice
    await page.getByTestId('question-card-4').locator('input, textarea').first().fill('binomial');
    await page.getByTestId('fill-check-4').click();
    await page.getByTestId('spoken-typed').fill('A polynomial has terms with whole number powers and the highest power is the degree');
    await page.getByTestId('spoken-submit').click();
    await expect(page.getByTestId('answered-count')).toHaveText('6 of 6 answered');
    await page.getByTestId('see-results').click();
    await expect(page.getByLabel('Right on your own: 3')).toBeVisible();
    await expect(page.getByLabel('Right with help: 2')).toBeVisible();
    await expect(page.getByLabel('To go over again: 1')).toBeVisible();
    await expect(page.getByText(/None\s+\(You picked first\)/)).toBeVisible();
    await shot(page, 'student-result');
    await expect.poll(async () => (await sql(`select score from topic_attempts where student_id = '${older.id}'`)).length).toBe(1);
    const [row] = await sql(`select per_question_results -> 2 as q from topic_attempts where student_id = '${older.id}'`);
    expect(row.q).toMatchObject({ type: 'mcq', attempts: 2, hintShown: true, firstAnswer: '5', studentAnswer: '7', options: ['0', '5', '7', '12'] });
    expect(page.problems).toEqual([]);
    await page.context().close();
  });

  const seesEveryAnswer = async (page) => {
    // Bars, not counts: 5 marked answers, 4 right, 2 of them alone, and 8 of 10 for the explanation.
    await expect(page.getByLabel('Practice tests done: 1')).toBeVisible();
    await expect(page.getByTestId('trend-too-few')).toContainText('only one week');
    const all = page.getByTestId('overall');
    for (const line of [/Understanding.*50%, needs work/, /Accuracy.*80%/, /Without hints.*40%, needs work/, /Using it.*100%/, /Explaining.*80%/]) await expect(all).toContainText(line);
    const charts = page.getByTestId('result-charts');
    await charts.getByTestId('by-chapter').click();
    await expect(charts.getByTestId('bar-Chapter 2: Exploring Algebra')).toContainText('80%');
    await charts.getByRole('button', { name: /^Chapter 2: Exploring Algebra/ }).click();
    await expect(charts.getByTestId('bar-details')).toContainText(/Using it.*100%.*Inside: Polynomials/);
    await expect(page.getByText('Skill Checks', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Right alone: 3, Right with help: 2, Wrong: 1')).toBeVisible();
    await page.locator('[data-testid^="test-"]').first().click();
    await expect(page.getByTestId('answer-4')).toContainText('Wrong');
    await expect(page.getByTestId('answer-4')).toContainText('Picked first');
    await expect(page.getByTestId('answer-4')).toContainText('Hint seen: Think of a straight line');
    await expect(page.getByTestId('answer-6')).toContainText('You explained the terms well.');
    expect(page.problems).toEqual([]);
  };

  await test.step('the parent sees it at once', async () => {
    const page = await open(browser, olderParent, '/parent/skill-results');
    await expect(page.getByText('Choose a child', { exact: true })).toBeVisible();
    await shot(page, 'parent-list');
    await page.getByTestId(`practice-${older.id}`).click();
    await page.getByTestId('done').waitFor();
    await shot(page, 'parent-done');
    await seesEveryAnswer(page);
    await shot(page, 'parent');
    await page.context().close();
  });

  for (const [who, name, url] of [[teacher, 'teacher', '/teacher/skill-results'], [schoolAdmin, 'school', '/school-admin/skill-results']]) {
    await test.step(`the ${name} finds it by topic`, async () => {
      const page = await open(browser, who, url);
      await expect(page.getByText('Choose a student', { exact: true })).toBeVisible();
      await shot(page, `${name}-students`);
      await page.getByTestId('tab-charts').click();
      const charts = page.getByTestId('result-charts');
      await charts.getByTestId('by-class').click();
      await charts.getByRole('button', { name: /^Grade 9 A, 1 of 1 student/ }).click();
      await expect(charts.getByTestId('bar-details')).toContainText('Mathematics');
      await shot(page, `${name}-classes`);
      await charts.getByTestId('by-chapter').click();
      await expect(charts.getByTestId('bar-Chapter 2: Exploring Algebra')).toBeVisible();
      await shot(page, `${name}-chapters`);
      await page.getByTestId('tab-students').click();
      await page.getByTestId('practice-search').fill('polynom');
      await expect(page.getByTestId(`practice-${PEOPLE.student.id}`)).toHaveCount(0);
      await shot(page, `${name}-list`);
      await page.getByTestId(`practice-${older.id}`).click();
      await seesEveryAnswer(page);
      await shot(page, name);
      await page.context().close();
    });
  }

  await test.step('improvement by week and by month', async () => {
    // The same test, taken again and again in the past, worse each time further back.
    const past = [[9, 3], [16, 2], [37, 2], [70, 1]];
    for (const [days, right] of past) {
      await sql(`insert into topic_attempts (student_id, topic, subject, grade, curriculum, total_questions, correct_answers, score, created_at) values ('${older.id}', 'Polynomials', 'Mathematics', 'Grade 9', 'CBSE', 5, ${right}, ${right * 20}, now() - interval '${days} days')`);
    }
    const page = await open(browser, olderParent, `/parent/skill-results?learnerId=${older.id}`);
    const card = page.getByTestId('improvement');
    await expect(card.getByTestId('change-accuracy')).toContainText('Accuracy: up 20 points');
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'improvement-week');
    await page.setViewportSize({ width: 390, height: 844 });
    await card.getByTestId('trend-month').click();
    await expect(card.getByTestId('trend-column')).toHaveCount(6);
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'improvement-month-phone');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(page.problems).toEqual([]);
    await page.context().close();
  });

  await test.step('a progress page can open the student directly; a phone shows it well', async () => {
    const page = await open(browser, teacher, `/teacher/skill-results?learnerId=${older.id}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('practice-view').waitFor();
    await expect(page.getByText(older.name).first()).toBeVisible();
    await shot(page, 'phone');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.context().close();
  });

  await test.step('another school sees nothing', async () => {
    const page = await open(browser, otherTeacher, `/teacher/skill-results?learnerId=${older.id}`);
    await expect(page.getByText('Student not found.')).toBeVisible();
    await page.context().close();
  });
});
