// The parent's Weekly Progress Report and Progress Nudges: made when the parent
// opens the website, shown in the bell, and switched off in Settings.
import { test, expect } from '@playwright/test';
import people from './people.cjs';
import { PEOPLE, sql, open } from './helpers.js';

const { student, parent } = PEOPLE;
const API = `http://localhost:${people.ports.api}`;
const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : null);
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

/** The bell and the saved switches are real; the rest of the website is offline as in the other tests. */
async function openParent(browser, url) {
  const page = await open(browser, parent, 'about:blank');
  const real = (match, service) => page.context().route(match, async (route) => {
    const r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const at = new URL(r.url());
    const path = at.pathname.slice(at.pathname.search(/\/(notifications|messages\/notifications-summary|user\/preferences)/));
    const { authorization } = r.headers();
    const res = await fetch(`${API}/${service}${path}${at.search}`, { method: r.method(), headers: { 'Content-Type': 'application/json', ...(authorization ? { authorization } : {}) }, body: r.postData() || undefined });
    return route.fulfill({ status: res.status, body: await res.text(), headers: { ...CORS, 'content-type': 'application/json' } });
  });
  await real(/\/notifications(-summary|\/|\?|$)/, 'messages');
  await real(/\/user\/preferences/, 'profile');
  await page.goto(url);
  return page;
}

test('a parent gets the weekly report and a tip, opens them, and can switch them off', async ({ browser }) => {
  const wrong = JSON.stringify(Array(5).fill({ question: 'What is 0.5 + 0.25?', type: 'mcq', options: ['0.30', '0.75'], studentAnswer: '0.30', correctAnswer: '0.75', isCorrect: false, attempts: 2, hintShown: true })).replace(/'/g, "''");
  // The child has been here for a while and took one test last week and one today.
  await sql(`update users set created_at = now() - interval '60 days' where id = '${student.id}'`);
  for (const at of [`date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' - interval '3 days'`, 'now()']) {
    await sql(`insert into topic_attempts (student_id, topic, subject, grade, curriculum, total_questions, correct_answers, score, per_question_results, created_at) values ('${student.id}', 'Decimals', 'Mathematics', 'Grade 3', 'CBSE', 5, 0, 0, '${wrong}', ${at})`);
  }

  await test.step('both are in the bell, and the tip opens the child and the topic', async () => {
    const page = await openParent(browser, '/parent/settings');
    await expect.poll(async () => (await sql('select 1 from notifications')).length).toBe(2);
    await expect(page.getByText('Soon', { exact: true })).toHaveCount(1); // two-factor sign-in only
    await page.getByLabel('Weekly Progress Report').scrollIntoViewIfNeeded();
    await shot(page, 'updates-settings');
    await expect(page.getByTestId('header-bell-badge')).toHaveText('2', { timeout: 20_000 });
    await page.getByTestId('header-bell-badge').click();
    await expect(page.getByText(`Weekly report: ${student.name}`).first()).toBeVisible();
    await expect(page.getByText(/1 practice test, average 0%/).first()).toBeVisible();
    await shot(page, 'updates-bell');
    await page.locator('[data-testid^="notif-item-"]').filter({ hasText: 'needs help with Decimals' }).click();
    await page.getByTestId('practice-view').waitFor();
    await expect(page).toHaveURL(/parent\/skill-results/);
    await expect(page.getByText(student.name).first()).toBeVisible();
    await shot(page, 'updates-opened');
    expect(page.problems).toEqual([]);
    await page.context().close();
  });

  await test.step('switched off, the report leaves the bell and the choice is saved', async () => {
    const page = await openParent(browser, '/parent/settings');
    await expect(page.getByTestId('header-bell-badge')).toHaveText('1', { timeout: 20_000 }); // the tip was read
    await page.getByLabel('Weekly Progress Report').click();
    await expect.poll(async () => (await sql(`select data from user_preferences where user_email = '${parent.email}'`))[0]?.data?.weeklyReport).toBe(false);
    await expect(page.getByTestId('header-bell-badge')).toHaveCount(0, { timeout: 20_000 });
    await page.context().close();
    const again = await openParent(browser, '/parent/settings'); // a new browser: the choice comes from the server
    await expect(again.getByLabel('Weekly Progress Report')).not.toBeChecked({ timeout: 20_000 });
    await expect(again.getByLabel('AI Progress Nudges')).toBeChecked();
    await again.context().close();
  });
});
