const supertest = require('supertest');

// supertest where every request is signed in as the person it names (the token is
// the email; mock firebaseAdmin with verifyIdToken: async (email) => ({ email })).
// A later .set('Authorization', …) still wins.
const tokenFor = (email) => `Bearer ${email || 'someone@x.com'}`;

function signedIn(app) {
  const agent = supertest(app);
  return Object.fromEntries(['get', 'post', 'patch', 'delete'].map((method) => [method, (url) => {
    const query = new URL(url, 'http://test').searchParams;
    const req = agent[method](url).set('Authorization', tokenFor(query.get('userEmail') || query.get('email')));
    const send = req.send.bind(req);
    req.send = (body) => {
      const email = body?.userEmail || body?.senderEmail || body?.parentEmail;
      if (email) req.set('Authorization', tokenFor(email));
      return send(body);
    };
    return req;
  }]));
}

module.exports = { signedIn };
