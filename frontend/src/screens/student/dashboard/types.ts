export interface UpcomingDeadline {
  id: string;
  title: string;
  date: string;
  note: string;
}

export interface TopicPerf {
  avgScore: number | null;
  quizCount: number;
  sessions: number;
  lastActivity?: string;
}

export interface PerfData {
  topics: Record<string, TopicPerf>;
  avgScore: number | null;
}

export interface SubjectChapters {
  subject: string;
  chapters: string[];
}
