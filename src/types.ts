export interface ExamPackage {
  id: string;
  name: string;
  category: string;
  description: string;
  totalDurationMinutes: number;
  totalQuestions: number;
  subExams: string[];
  subExamsConfig?: {
    [subtestName: string]: {
      durationMinutes: number;
      questionCount: number;
    }
  };
  isPremium?: boolean;
}

export interface Question {
  id: string;
  examId: string;
  subExamName: string;
  questionText: string;
  questionImage?: string;
  questionImagePosition?: string;
  options: {
    [key: string]: string; // A, B, C, D, E keys
  };
  optionImages?: {
    [key: string]: string;
  };
  optionImagePositions?: {
    [key: string]: string;
  };
  correctOption: string; // 'A', 'B', 'C', 'D', 'E'
  explanation: string;
  isPublished?: boolean;
}

export interface StudentAttempt {
  id: string;
  userId: string;
  examId: string;
  status: 'ON_PROGRESS' | 'SUBMITTED';
  startTime: string; // ISO String
  endTime?: string; // ISO String
  answers: {
    [questionId: string]: string; // Chosen option
  };
  doubtfulAnswers?: {
    [questionId: string]: boolean; // True if flagged "ragu-ragu"
  };
  tabSwitchViolations: number;
  finalScore?: number;
  correctCount?: number;
  incorrectCount?: number;
  emptyCount?: number;
  subtestIndex?: number;
  subtestName?: string;
  disqualified?: boolean;
}

export function cleanQuestionText(text: string): string {
  if (!text) return "";
  let cleaned = text.trim();
  
  // Clean trailing variations of JAWABAN / KUNCI: X with or without punctuation/parens at the end of the text
  cleaned = cleaned.replace(/\s*\(?(?:KUNCI\s*)?(?:JAWABAN\s*NYA|JAWABAN|KUNCI|ANSWER|ANS)\s*[\-:]?\s*[A-E]\s*\)?[\.\s]*$/gi, '').trim();
  
  return cleaned;
}

export function normalizeSubtestName(name: string): string {
  if (!name) return "";
  let clean = name.trim();
  // Remove "TPS - ", "TPS : ", "TPS-", "TPS " prefix case-insensitive
  clean = clean.replace(/^TPS\s*[\-:\s]\s*/i, '');
  return clean;
}

export interface UserRegistry {
  id: string;
  email: string;
  fullname: string;
  role: 'admin' | 'student';
  categoryInterest?: string;
  password?: string;
  photoUrl?: string;
  phone?: string;
  school?: string;
}

export interface LockState {
  id: string;
  locks: {
    [packageId: string]: boolean; // True if locked/premium, false if unlocked
  };
}
