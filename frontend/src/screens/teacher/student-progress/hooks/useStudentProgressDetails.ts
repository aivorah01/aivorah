import { useEffect, useState } from 'react';
import ASSIGNMENTS_SERVER_URL from '../../../../config/assignmentsServerUrl';
import { authHeader } from '../../../../services/authHeader';
import { fetchTeacherRecentActivity } from '../../dashboard/services/teacherDashboardService';
import { followupApi, type LearningReport } from '../../../student/learning-paths/practice-followup/services/practiceFollowupApi';

type Assignment = { id: string; title: string; dueDate?: string; status?: string; closed?: boolean };
type Activity = { studentId: string; text: string; timestamp: string };
type Details = { pending: boolean; report?: LearningReport; assignments?: Assignment[]; activity?: Activity[] };

async function incompleteAssignments(studentId: string) {
  const res = await fetch(`${ASSIGNMENTS_SERVER_URL}/assignments?studentId=${encodeURIComponent(studentId)}`, { headers: await authHeader() });
  if (!res.ok) throw new Error('Could not load assignments.');
  const data: Assignment[] = await res.json();
  if (!Array.isArray(data)) throw new Error('Invalid assignments response.');
  return data.filter(assignment => assignment.status === 'pending').sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
}

export function useStudentProgressDetails(studentId: string, email?: string) {
  const [details, setDetails] = useState<Details>({ pending: true });
  useEffect(() => {
    let current = true;
    if (!email) return;
    Promise.allSettled([
      followupApi.learningReport(studentId),
      incompleteAssignments(studentId),
      fetchTeacherRecentActivity(email),
    ]).then(([report, assignments, activity]) => {
      if (!current) return;
      const learningReport = report.status === 'fulfilled' && report.value?.student?.id === studentId && Array.isArray(report.value.tests) ? report.value : undefined;
      const currentActivity: Activity[] | undefined = activity.status === 'fulfilled' && Array.isArray(activity.value)
        ? (activity.value as Activity[]).filter(event => event.studentId === studentId) : undefined;
      const attempts = learningReport?.tests
        .filter(test => !currentActivity?.some(event => event.timestamp === test.takenAt))
        .map(test => ({ studentId, timestamp: test.takenAt, text: `Quiz attempt · ${test.topic}` }));
      setDetails({
        pending: false,
        report: learningReport,
        assignments: assignments.status === 'fulfilled' ? assignments.value : undefined,
        activity: currentActivity || attempts
          ? [...(currentActivity || []), ...(attempts || [])].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, 8)
          : undefined,
      });
    });
    return () => { current = false; };
  }, [studentId, email]);
  return details;
}
