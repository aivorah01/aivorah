/**
 * Assignments a student has handed in, from the saved submissions (one per
 * assignment and student). student_stats.assignments_done was never counted up,
 * so parents saw "0 assignments done" next to a finished one.
 * Answers { student_id: number }; empty when it can't be read.
 */
async function assignmentsDone(supabase, studentIds) {
  const { data, error } = await supabase.from('assignment_submissions').select('student_id').in('student_id', studentIds);
  if (error) console.warn('[assignmentsDone]', error.message);
  const count = {};
  for (const r of Array.isArray(data) ? data : []) count[r.student_id] = (count[r.student_id] || 0) + 1;
  return count;
}

module.exports = { assignmentsDone };
