// The one event this engine listens to. Its shape is part of teaching.v1.
const TYPE = 'assessment.completed.v1';
const text = (v, max = 200) => typeof v === 'string' && v.length > 0 && v.length <= max;

function checkEvent(e) {
  const bad = [];
  if (e?.type !== TYPE) return [`type must be ${TYPE}`];
  if (!text(e.eventId)) bad.push('eventId');
  if (!/^(school|learner):.+/.test(e.tenantKey || '')) bad.push('tenantKey');
  if (!/^[0-9a-f-]{36}$/i.test(e.learnerId || '')) bad.push('learnerId');
  if (!text(e.conceptId)) bad.push('conceptId');
  if (Number.isNaN(Date.parse(e.occurredAt))) bad.push('occurredAt');
  const d = e.data || {};
  if (!text(d.sessionId) || !text(d.state) || !Number.isInteger(d.correct) || !Number.isInteger(d.total) || d.correct < 0 || d.correct > d.total) bad.push('data');
  return bad;
}
module.exports = { checkEvent, TYPE };
