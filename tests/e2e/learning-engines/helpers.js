import { createRequire } from 'module';
import people from './people.cjs';

const require = createRequire(import.meta.url);
const { items } = require('../../../backend/assessment-service/data/item-bank.js');
const { lessons } = require('../../../backend/content-service/data/lessons.js');
const FIREBASE_KEY = /apiKey: '([^']+)'/.exec(require('fs').readFileSync(new URL('../../../frontend/src/config/firebase.ts', import.meta.url), 'utf8'))[1];

export const { PEOPLE } = people;
export const PLACE_VALUE = 'math.place-value.three-digit';
export const ADDITION = 'math.addition.regrouping';
const bank = new Map(items.map((i) => [i.prompt, i]));
const practiceAnswers = new Map(lessons.flatMap((l) => l.steps).filter((s) => s.type === 'practice').map((s) => [s.prompt, s.answer]));

/** A question to the test database. Only for setting the scene or letting time pass. */
export async function sql(query) {
  const r = await fetch(`http://127.0.0.1:${people.ports.sql}`, { method: 'POST', body: query });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

/** A browser where this person is signed in. page.problems collects crashes and failed engine calls. */
export async function open(browser, person, url) {
  const { email, name, role, grade, schoolId } = person;
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const token = `${part({ alg: 'none' })}.${part({ email, sub: email, exp: Math.floor(Date.now() / 1000) + 3600 })}.x`;
  const context = await browser.newContext();
  const profile = { name, email, role, roles: [role], activeRole: role, grade, schoolId, emailVerified: true, onboardingComplete: true, curriculum: 'CBSE', authProvider: 'password', accountStatus: 'active' };
  const user = { uid: email, email, emailVerified: true, displayName: name, isAnonymous: false, providerData: [{ providerId: 'password', uid: email, email }], stsTokenManager: { refreshToken: 'r', accessToken: token, expirationTime: Date.now() + 3_600_000 }, createdAt: '1', lastLoginAt: '1', apiKey: FIREBASE_KEY, appName: '[DEFAULT]' };
  await context.addInitScript(([key, profileText, userText]) => {
    if (location.hostname !== 'localhost') return; // an empty frame inside the page
    const save = (k, v) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); };
    save('ai_mentor_user_profile', profileText);
    save(key, userText);
    localStorage.setItem('aivorah_last_active_ts', String(Date.now()));
    sessionStorage.setItem('aivorah_auth_this_session', '1');
    sessionStorage.setItem('aivorah-intro-seen', '1');
  }, [`firebase:authUser:${FIREBASE_KEY}:[DEFAULT]`, JSON.stringify(profile), JSON.stringify(user)]);
  // Nothing leaves this computer: Firebase gets a stand-in, everything else is "offline".
  await context.route((u) => u.hostname !== 'localhost', (route) => {
    const at = route.request().url();
    if (at.includes('accounts:lookup')) return route.fulfill({ json: { users: [{ localId: email, email, emailVerified: true, displayName: name, providerUserInfo: [{ providerId: 'password', email }] }] } });
    if (at.includes('securetoken')) return route.fulfill({ json: { access_token: token, id_token: token, refresh_token: 'r', expires_in: '3600' } });
    return route.fulfill({ status: 500, json: { error: 'offline' }, headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && /\/(assessment|content|teaching|engines)\//.test(new URL(r.url()).pathname)) page.problems.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(url);
  return page;
}

/** Answers every question of the open check. mixUp: choose the wrong answer that shows this mix-up where there is one. */
export async function answerCheck(page, { mixUp } = {}) {
  await page.getByTestId('check-question').waitFor();
  for (let n = 0; n < 12 && !(await page.getByTestId('check-result').isVisible()); n += 1) {
    const prompt = await page.getByTestId('check-question').innerText();
    const item = bank.get(prompt);
    const wrong = mixUp && Object.entries(item.misconceptions).find(([, m]) => m === mixUp)?.[0];
    if (item.type === 'mcq') await page.getByTestId(`option-${wrong || item.answer.optionId}`).click();
    else await page.getByTestId('answer-input').fill(item.type === 'explain' ? 'The digit is in the tens place so it is worth ten times more' : String(wrong || item.answer.value));
    await page.getByTestId('answer-send').click();
    await page.getByTestId('feedback').waitFor();
    await page.getByTestId('next').last().click();
    await page.getByTestId('feedback').waitFor({ state: 'detached' });
    await page.getByTestId('check-result').or(page.getByTestId('check-question')).first().waitFor();
  }
  await page.getByTestId('check-result').waitFor();
}

/** Goes through the open lesson. firstTry: a wrong answer to give once, to see the hint. */
export async function doLesson(page, { firstTry, stopAfterHint } = {}) {
  await page.getByTestId('lesson').or(page.getByTestId('practice-input')).first().waitFor();
  let wrong = firstTry;
  for (let n = 0; n < 30 && !(await page.getByTestId('lesson-done').isVisible()); n += 1) {
    const input = page.getByTestId('practice-input');
    if (await input.isVisible()) {
      const lesson = await page.getByTestId('lesson').innerText();
      const answer = [...practiceAnswers].find(([prompt]) => lesson.includes(prompt))[1];
      if (wrong) {
        await input.fill(wrong);
        await page.getByTestId('practice-send').click();
        await page.getByTestId('practice-message').waitFor();
        if (stopAfterHint) return;
        wrong = null;
      }
      await input.fill(String(answer));
      await page.getByTestId('practice-send').click();
      await page.getByTestId('practice-done').waitFor();
    }
    await page.getByTestId('lesson-next').click();
    await page.waitForTimeout(150); // the next step slides in
  }
  await page.getByTestId('lesson-done').waitFor();
}

/** Everything this learner did happened this many days earlier. */
export const daysPass = async (person, days) => {
  await sql(`update assessment_responses set answered_at = answered_at - interval '${days} days' where learner_id = '${person.id}'`);
  await sql(`update assessment_sessions set created_at = created_at - interval '${days} days', completed_at = completed_at - interval '${days} days' where learner_id = '${person.id}'`);
  await sql(`update teaching_sessions set created_at = created_at - interval '${days} days', completed_at = completed_at - interval '${days} days' where learner_id = '${person.id}'`);
};
