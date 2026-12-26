const isoDay = (d) => d.toISOString().split('T')[0];

// The saved streak only changes when the student opens the app, so after a missed
// day the old number would stay. Shown as 0 once yesterday passed without them.
function shownStreak(row, now = new Date()) {
  const yesterday = isoDay(new Date(now.getTime() - 86400000));
  return row?.last_active_date && String(row.last_active_date).slice(0, 10) >= yesterday ? (row.current_streak || 0) : 0;
}

module.exports = { shownStreak };
