// Emails with a password-reset or verify link send people to the address the app
// says it runs on. Anyone can call those routes, so only our own addresses are
// accepted: otherwise a real Aivorah email could carry the reset code to a stranger.
const APP_URL = 'https://aivorah.ai';

const OURS = [
  /^https:\/\/(www\.)?aivorah\.ai$/i,
  /^https:\/\/aivorah-frontend-kappa\.vercel\.app$/i,
  // Vercel previews of our own team only; the team part of the name can't be taken by others.
  /^https:\/\/aivorah-frontend-[a-z0-9-]+-aivorah01-8823s-projects\.vercel\.app$/i,
];
const LOCAL = /^http:\/\/localhost(:\d+)?$/i;

function isAppOrigin(origin) {
  const value = String(origin || '');
  const extra = (process.env.APP_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return OURS.some((re) => re.test(value)) || extra.includes(value) || LOCAL.test(value);
}

/** The app address to put in a link: the one asked for when it is ours, else aivorah.ai. */
const appOrigin = (asked) => (isAppOrigin(asked) ? asked : APP_URL);

/** A full address to send someone on to, only when it is on our own site. */
function appRedirect(url, fallback = `${APP_URL}/verify-success`) {
  try { return isAppOrigin(new URL(String(url)).origin) ? String(url) : fallback; } catch { return fallback; }
}

module.exports = { appOrigin, appRedirect, isAppOrigin };
