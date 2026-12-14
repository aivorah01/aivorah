export interface ChatMsg {
  id: number;
  role: 'user' | 'ai';
  text: string;
  failed?: boolean;
}

export type FaqCategory = 'Assignments' | 'Students' | 'Grading & Progress' | 'Messages' | 'Challenges' | 'Support';

export interface Faq {
  q: string;
  a: string;
  category?: FaqCategory;
}
