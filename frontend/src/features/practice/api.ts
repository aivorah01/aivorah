// Practice test results for parents, teachers and the school.
import ASSESSMENT_SERVER_URL from '../../config/assessmentServerUrl';
import { callEngine } from '../assessment/api';
import type { PracticeDetail, PracticeRow } from './types';

const as = (asParent: boolean) => (asParent ? '?as=parent' : '');

export const practiceApi = {
  learners: (asParent = false) => callEngine<{ learners: PracticeRow[] }>(ASSESSMENT_SERVER_URL, 'GET', `/practice/learners${as(asParent)}`).then((d) => d.learners),
  learner: (learnerId: string, asParent = false) => callEngine<PracticeDetail>(ASSESSMENT_SERVER_URL, 'GET', `/practice/learners/${encodeURIComponent(learnerId)}${as(asParent)}`),
};
