const test = require('node:test');
const assert = require('node:assert');
const { isTestAccount, isTestSchool } = require('../shared/testAccounts');

test('our own check accounts and schools are recognised, real ones are not', () => {
  for (const u of [{ email: 'e2e.student@aivorah.test' }, { email: 'x@y.invalid' }, { name: 'E2E Student', email: 'a@gmail.com' }]) assert.equal(isTestAccount(u), true);
  for (const u of [{ email: 'test@gmail.com', name: 'Asha' }, { email: 'a@latest.com', name: 'Teste2e' }, {}, null]) assert.equal(isTestAccount(u), false);
  assert.equal(isTestSchool({ name: 'E2E School' }), true);
  assert.equal(isTestSchool({ name: 'Seed Test School 2' }), true);
  assert.equal(isTestSchool({ name: 'Delhi Public School' }), false);
});
