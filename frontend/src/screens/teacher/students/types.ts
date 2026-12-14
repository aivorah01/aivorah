import type { StudentStatus } from '../../../utils/studentStatus';

export type Student = {
  id: string;
  name: string;
  email: string;
  grade: string;
  section?: string | null;
  class?: string | null;
  subject: string;
  curriculum: string | null;
  xpPoints: number;
  level: number;
  currentStreak: number;
  studyTime: number;
  completedTopics: string[];
  totalTopics?: number | null;
  progressPct: number;
  assignmentsDone: number;
  lastActive: string;
  needsAttention: boolean;
  status?: StudentStatus;
  photoUrl?: string;
  createdAt?: string | null;
  hasStarted?: boolean;
};

export type AddTab = 'create' | 'link' | 'bulk';

export interface StudentStats {
  total: number;
  onTrack: number;
  attention: number;
  activeToday: number;
  inactive: number;
  streakRisk: number;
  topPerformers: number;
  avgProgress: number | null;
  bestStreak: number | null;
}
