export const classOf = (l: { grade: string | null; section: string | null }) => {
  const grade = String(l.grade || '').replace(/^(grade|class)\s*/i, '');
  return grade ? `Grade ${grade}${l.section ? ` ${l.section}` : ''}` : 'No class';
};
/** Grade 9 before Grade 10. */
export const byClass = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
