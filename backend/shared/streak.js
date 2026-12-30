// The one way to show a day streak.
// student_stats.current_streak holds the finished days in a row; the last active day is added when
// the next day starts (leaderboard-service computeStreakRollover). Until then that day is added here,
// so a lesson counts at once. After a missed day the saved number is old, so 0 is shown.
const isoDay = (d) => d.toISOString().split('T')[0];

function shownStreak(row, now = new Date()) {
  const last = row?.last_active_date ? String(row.last_active_date).slice(0, 10) : '';
  if (!last || last < isoDay(new Date(now.getTime() - 86400000))) return 0;
  const active = (row.today_study_minutes || 0) > 0 || (row.today_xp || 0) > 0;
  return (row.current_streak || 0) + (active ? 1 : 0);
}

module.exports = { shownStreak };
