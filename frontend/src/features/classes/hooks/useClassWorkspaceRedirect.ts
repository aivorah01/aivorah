import { useEffect } from 'react';
import { fetchMyClasses } from '../api/classesApi';
import { fetchStudentRoster } from '../../../screens/teacher/student-progress/services/studentProgressService';
import { normalizeGrade } from '../../../screens/teacher/student-progress/utils/rosterFilters';
import { fetchReportClasses } from '../../../screens/teacher/student-report/services/studentReportApi';

export function useClassWorkspaceRedirect({
  navigation, params, email, enabled, tab,
}: {
  navigation: any;
  params?: { grade?: string; section?: string; studentId?: string; skillId?: string; skillNonce?: number };
  email?: string;
  enabled: boolean;
  tab: 'reports' | 'progress';
}) {
  const { grade, section, studentId, skillId, skillNonce } = params || {};
  useEffect(() => {
    if (!enabled || !email || typeof navigation?.isFocused !== 'function') return;
    let cancelled = false;
    async function resolveClass() {
      const classes = await fetchMyClasses();
      let targetGrade = grade;
      let targetSection = section;
      if (!targetGrade && studentId) {
        const student = (await fetchStudentRoster(email!)).find(item => item.id === studentId);
        if (!student) return;
        targetGrade = student.grade;
        targetSection = student.section ?? '';
      }
      const matches = (item: { grade: string; section: string }) =>
        (!targetGrade || normalizeGrade(item.grade) === normalizeGrade(targetGrade))
        && (targetSection === undefined || item.section === targetSection);
      let matching: Array<{ grade: string; section: string; label: string }> = classes.filter(matches);
      if (matching.length === 0) {
        const reportClasses = await fetchReportClasses();
        matching = reportClasses.grades.flatMap(item => item.sections.map(({ section }) => ({
          grade: item.grade, section, label: [item.grade, section].filter(Boolean).join(' '),
        }))).filter(matches);
      }
      if (matching.length !== 1 || cancelled || !navigation.isFocused()) return;
      const [item] = matching;
      navigation.navigate('ClassDetail', { ...item, tab, studentId, skillId, skillNonce });
    }
    void resolveClass().catch(() => {});
    return () => { cancelled = true; };
  }, [navigation, email, enabled, grade, section, studentId, skillId, skillNonce, tab]);
}
