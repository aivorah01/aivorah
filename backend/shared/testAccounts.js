/**
 * Our own automatic checks use accounts and schools in the live database
 * ("E2E Student", e2e.student@aivorah.test, "Seed Test School"). Real families
 * must not meet them in a leaderboard, a contact list or the school list.
 * .test and .invalid can never be a real person's email address.
 */
const isTestAccount = (u) => /\.(test|invalid)$/i.test(String(u?.email || '').trim()) || /^(E2E\b|Test (Student|Parent|Teacher|User)\b|Fourteen YearOld$)/i.test(String(u?.name || '').trim());
const isTestSchool = (s) => /^(E2E\b|Seed Test School)/i.test(String(s?.name || '').trim());

module.exports = { isTestAccount, isTestSchool };
