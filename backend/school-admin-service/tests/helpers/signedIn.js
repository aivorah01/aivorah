const supertest = require('supertest');

// supertest where every request is signed in as the adminEmail in its address (the
// token is the email; mock services/firebaseToken with verifyIdToken: async (t) => ({ email: t })).
// No adminEmail: not signed in. A later .set('Authorization', ...) still wins.
module.exports = (app) => {
  const agent = supertest(app);
  return Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map((method) => [method, (url) => {
    const email = new URL(url, 'http://test').searchParams.get('adminEmail');
    const req = agent[method](url);
    return email ? req.set('Authorization', `Bearer ${email}`) : req;
  }]));
};
