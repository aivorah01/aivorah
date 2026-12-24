// One learner's whole story in a real browser: an admin approves the material,
// the student takes a check, gets the lesson that fits the mistake, is checked
// again without help, a teacher scores the explanations, the skill becomes
// strong, is remembered a week later, and the next skill opens.
import { test, expect } from '@playwright/test';
import { PEOPLE, PLACE_VALUE, ADDITION, sql, open, answerCheck, doLesson, daysPass } from './helpers.js';

const { student, teacher, otherTeacher, schoolAdmin, parent, admin } = PEOPLE;
const skill = (page, id) => page.getByTestId(`go-${id}`);

async function teacherScoresAll(browser) {
  const page = await open(browser, teacher, '/teacher/skill-results');
  await page.getByTestId('tab-reviews').click();
  const save = page.locator('[data-testid^="save-"]');
  await save.first().or(page.getByTestId('reviews-empty')).first().waitFor();
  let scored = 0;
  while (await save.count()) {
    const left = await save.count();
    await page.getByText('Clearly explained', { exact: true }).first().click();
    await save.first().click();
    await expect(save).toHaveCount(left - 1);
    scored += 1;
  }
  await page.getByTestId('reviews-empty').waitFor();
  expect(page.problems).toEqual([]);
  await page.context().close();
  return scored;
}

test('from the first check to a remembered skill', async ({ browser }) => {
  let page;
  await test.step('before anything is approved the student sees no lessons', async () => {
    page = await open(browser, student, '/skill-lessons');
    await page.getByTestId('lessons-empty').waitFor();
    await page.context().close();
  });

  await test.step('the admin reads and approves a lesson, and sees the engines working', async () => {
    const a = await open(browser, admin, '/admin-skill-lessons');
    await a.getByTestId(`lesson-concept-${PLACE_VALUE}`).click();
    await a.getByTestId('read-place-value-idea').click();
    await a.getByTestId('approve-place-value-idea').click();
    await a.getByTestId('lesson-place-value-idea').waitFor({ state: 'detached' });
    expect(await sql("select review_status from content_lessons where lesson_id = 'place-value-idea'")).toEqual([{ review_status: 'approved' }]);
    await a.getByTestId('lessons-tab-engines').click();
    await expect(a.getByTestId('engines')).toBeVisible();
    await expect(a.locator('[data-testid^="engine-aivorah"], [data-testid^="engine-"]').first()).toBeVisible();
    expect(a.problems).toEqual([]);
    await a.context().close();
    // The other 24 lessons and 160 questions, without 184 more taps.
    await sql("update content_lessons set review_status = 'approved'");
    await sql("update assessment_items set review_status = 'approved'");
  });

  await test.step('the first check, with a real mix-up', async () => {
    page = await open(browser, student, '/skill-lessons');
    await expect(async () => {
      if (!(await skill(page, PLACE_VALUE).isVisible())) await page.reload();
      await expect(skill(page, PLACE_VALUE)).toBeVisible({ timeout: 4000 });
    }).toPass({ timeout: 40_000 });
    await skill(page, PLACE_VALUE).click();
    await answerCheck(page, { mixUp: 'mis.place_value.face_value' });
  });

  await test.step('the lesson fits the mistake; a wrong try opens a hint; a reload keeps the place', async () => {
    await page.getByTestId('result-lessons').click();
    await expect(page.getByText('See numbers with blocks')).toBeVisible();
    await skill(page, PLACE_VALUE).click();
    await doLesson(page, { firstTry: '265', stopAfterHint: true });
    await expect(page.getByText(/^Hint 1: /)).toBeVisible();
    await page.reload();
    await skill(page, PLACE_VALUE).click();
    await expect(page.getByTestId('practice-input')).toBeVisible();
    await doLesson(page);
    const [row] = await sql("select trace ->> 'reason' as reason, trace -> 'mixUp' ->> 'id' as mix from teaching_sessions");
    expect(row).toEqual({ reason: 'mix_up', mix: 'mis.place_value.face_value' });
  });

  await test.step('a new check without help; the event joins it to the lesson', async () => {
    await page.getByTestId('done-check').click();
    await answerCheck(page);
    await expect.poll(async () => (await sql('select 1 from teaching_sessions where post_score > pre_score')).length).toBe(1);
  });

  await test.step('a teacher scores the explanations, and the skill becomes strong', async () => {
    expect(await teacherScoresAll(browser)).toBeGreaterThan(0);
    for (let i = 0; i < 4; i += 1) {
      if ((await sql(`select state from assessment_mastery where concept_id = '${PLACE_VALUE}'`))[0].state === 'provisional_mastery') break;
      await page.goto('/skill-lessons');
      await skill(page, PLACE_VALUE).click();
      await page.getByTestId('check-question').or(page.getByTestId('lesson')).first().waitFor();
      if (await page.getByTestId('lesson').isVisible()) { await doLesson(page); await page.getByTestId('done-check').click(); }
      await answerCheck(page);
      await teacherScoresAll(browser);
    }
    expect(await sql(`select state from assessment_mastery where concept_id = '${PLACE_VALUE}'`)).toEqual([{ state: 'provisional_mastery' }]);
  });

  await test.step('the next skill opens', async () => {
    await page.goto('/skill-lessons');
    await expect(page.getByTestId(`next-${ADDITION}`)).toBeVisible();
  });

  await test.step('a week later the memory check confirms it', async () => {
    await daysPass(student, 8);
    await sql('delete from assessment_mastery'); // it is worked out again from the evidence
    await page.goto('/skill-check');
    await page.getByTestId(`start-${PLACE_VALUE}`).click();
    await answerCheck(page);
    expect(await sql("select purpose from assessment_sessions where purpose = 'retention'")).toHaveLength(1);
    expect(await sql(`select state from assessment_mastery where concept_id = '${PLACE_VALUE}'`)).toEqual([{ state: 'retained_mastery' }]);
    expect(page.problems).toEqual([]);
  });

  await test.step('parent, school and teacher see it; another school does not', async () => {
    const mum = await open(browser, parent, '/parent/skill-results');
    await mum.getByTestId(`practice-${student.id}`).click();
    await expect(mum.getByText('Strong and remembered').first()).toBeVisible();
    await expect(mum.getByTestId('lessons-done')).toBeVisible();
    expect(mum.problems).toEqual([]);
    for (const [who, url] of [[teacher, '/teacher/skill-results'], [schoolAdmin, '/school-admin/skill-results']]) {
      const p = await open(browser, who, url);
      await expect(p.getByTestId(`practice-${student.id}`)).toContainText('skill');
      await p.getByTestId(`practice-${student.id}`).click();
      await expect(p.getByText('Strong and remembered').first()).toBeVisible();
      expect(p.problems).toEqual([]);
      await p.context().close();
    }
    const other = await open(browser, otherTeacher, '/teacher/skill-results');
    await other.getByTestId('practice-search').or(other.getByTestId('practice-empty')).first().waitFor();
    await expect(other.getByText(student.name)).toHaveCount(0);
  });

  await test.step('the admin sees the objectives, the sources, the split numbers and the AI test results', async () => {
    const a = await open(browser, admin, '/admin-skill-lessons');
    await a.getByTestId('lessons-tab-skills').click();
    await expect(a.getByTestId('objective-pv.meaning.2')).toBeVisible();
    await a.goto('/admin-skill-checks');
    await a.getByTestId('bank-status-approved').click();
    await expect(a.locator('[data-testid^="source-"]').first()).toContainText('Source: Written for the Assessment Engine');
    await a.getByTestId('assessment-tab-numbers').click();
    await expect(a.getByText('Grade 3', { exact: true })).toBeVisible();
    await expect(a.getByText('100% (1 of 1)').first()).toBeVisible(); // strong now
    await a.getByTestId('assessment-tab-ai').click();
    await expect(a.getByTestId('ai-compare')).toBeVisible();
    await expect(a.getByTestId('ai-mastery')).toBeVisible();
    expect(a.problems).toEqual([]);
    await a.context().close();
  });
});
