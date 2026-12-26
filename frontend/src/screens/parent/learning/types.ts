export interface Child {
  id: string;
  name: string;
  email: string;
  grade: string;
  curriculum: string;
  school?: string;
}

export interface ChildReport {
  totalMinutes: number;
  totalAIChats: number;
  avgScore: number | null;
  topicCount: number;
}

export interface SubjectMeta {
  icon: string;
  accentDark: string; accentLight: string;
  bgFromDark: string; bgToDark: string;
  bgFromLight: string; bgToLight: string;
}

export interface AttemptQuestion {
  question: string;
  studentAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  timeSeconds: number | null;
}

export interface TopicAttempt {
  id: string;
  topic: string;
  subject: string;
  attemptNumber: number | null;
  score: number;
  passed: boolean;
  totalQuestions: number;
  correctAnswers: number;
  timeSpentSeconds: number;
  createdAt: string;
  questions: AttemptQuestion[];
}
