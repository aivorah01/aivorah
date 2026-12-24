// Made-up people and the addresses the test uses. No real account is involved.
const id = (n) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const SCHOOL = { alpha: id(901), beta: id(902) };
const PEOPLE = {
  student: { id: id(1), name: 'Asha Rao', email: 'asha@alpha.test', role: 'student', grade: 'Grade 3', section: 'A', schoolId: SCHOOL.alpha },
  older: { id: id(2), name: 'Dev Shah', email: 'dev@alpha.test', role: 'student', grade: 'Grade 9', section: 'A', schoolId: SCHOOL.alpha },
  teacher: { id: id(11), name: 'Neha', email: 'neha@alpha.test', role: 'teacher', schoolId: SCHOOL.alpha },
  otherTeacher: { id: id(12), name: 'Omar', email: 'omar@beta.test', role: 'teacher', schoolId: SCHOOL.beta },
  schoolAdmin: { id: id(14), name: 'Head', email: 'head@alpha.test', role: 'school_admin', schoolId: SCHOOL.alpha },
  parent: { id: id(15), name: 'Mum', email: 'mum@home.test', role: 'parent' },
  olderParent: { id: id(17), name: 'Dad', email: 'dad@home.test', role: 'parent' },
  admin: { id: id(16), name: 'Platform', email: 'admin@aivorah.ai', role: 'student', grade: 'Grade 3' },
};
const ports = { api: 4125, sql: 4126, web: 4199 };
module.exports = { SCHOOL, PEOPLE, ports };
