// "Connect to My School": a signed-in person without a school picks one and asks to
// join. This only records the request; the school admin approves it (routes/dashboard.js).
// Mounted at /school-access, NOT /school-admin: the caller is not an admin.
const express = require('express');
const router = express.Router();
const { isTestSchool } = require('../../shared/testAccounts');
const supabase = require('../services/supabase');
const { verifyIdToken } = require('../services/firebaseToken');
const { buildGradesSectionsView } = require('../services/academicStructure');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (v) => String(v || '').trim();

router.use(async (req, res, next) => {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
  try {
    req.email = clean((await verifyIdToken(token)).email).toLowerCase();
  } catch { /* answered below */ }
  if (!req.email) return res.status(401).json({ error: 'Please sign in again.' });
  next();
});

router.get('/schools', async (_req, res) => {
  const { data, error } = await supabase.from('schools').select('id, name').order('name');
  if (error) return res.status(500).json({ error: 'Could not load schools' });
  res.json((data || []).filter((s) => !isTestSchool(s)));
});

router.get('/structure', async (req, res) => {
  if (!req.query.schoolId) return res.status(400).json({ error: 'schoolId is required' });
  try {
    const grades = (await buildGradesSectionsView(req.query.schoolId))
      .filter((g) => !g.archived)
      .map((g) => ({ name: g.name, sections: g.sections.filter((s) => !s.archived).map((s) => s.name) }));
    res.json({ grades });
  } catch (err) {
    console.error('[GET /school-access/structure]', err.message);
    res.status(500).json({ error: 'Could not load grades' });
  }
});

router.post('/request', async (req, res) => {
  const schoolId = clean(req.body?.schoolId);
  const grade = clean(req.body?.grade) || null;
  const section = clean(req.body?.section) || null;
  const parentEmail = clean(req.body?.parentEmail).toLowerCase();
  if (!schoolId) return res.status(400).json({ error: 'Please choose your school first.' });
  if (parentEmail && !EMAIL_RE.test(parentEmail)) return res.status(400).json({ error: 'Please enter a valid parent email.' });
  try {
    const { data: user, error: userErr } = await supabase.from('users').select('id, school_id, status').eq('email', req.email).maybeSingle();
    if (userErr) throw userErr;
    if (!user) return res.status(404).json({ error: 'Account not found' });
    // Archived by the old school: the account may ask a new one (services/studentTransfer.js).
    if (user.school_id && user.status !== 'archived') return res.status(409).json({ error: 'Your account is already linked to a school.' });

    const { data: school, error: schoolErr } = await supabase.from('schools').select('id, name').eq('id', schoolId).maybeSingle();
    if (schoolErr) throw schoolErr;
    if (!school) return res.status(404).json({ error: 'School not found' });

    // Only noted for the admin. It does not link that parent: a wrong email would show
    // a stranger this child's results. Parents link with the code from My Kids.
    if (parentEmail) {
      const { data: pref, error: prefErr } = await supabase.from('user_preferences').select('data').eq('user_email', req.email).maybeSingle();
      if (prefErr) throw prefErr;
      const { error } = await supabase.from('user_preferences').upsert({
        user_email: req.email, data: { ...(pref?.data || {}), requestedParentEmail: parentEmail },
      }, { onConflict: 'user_email' });
      if (error) throw error;
    }

    const { data: pending, error: pendingErr } = await supabase.from('school_access_requests')
      .select('id').eq('user_email', req.email).eq('school_id', schoolId).eq('status', 'pending').limit(1).maybeSingle();
    if (pendingErr) throw pendingErr;
    const { error } = pending
      ? await supabase.from('school_access_requests').update({ grade, section }).eq('id', pending.id)
      : await supabase.from('school_access_requests').insert({ user_email: req.email, school_id: schoolId, grade, section, status: 'pending' });
    if (error) throw error;
    res.status(pending ? 200 : 201).json({ ok: true, status: 'pending', schoolName: school.name });
  } catch (err) {
    console.error('[POST /school-access/request]', err.message);
    res.status(500).json({ error: 'Could not send the request. Please try again.' });
  }
});

module.exports = router;
