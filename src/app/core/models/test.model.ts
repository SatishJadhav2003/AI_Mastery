export type TestStatus = 'draft' | 'published' | 'closed';
export type TestQuestionType = 'single' | 'multi' | 'true_false' | 'short';
export type AttemptStatus = 'in_progress' | 'submitted' | 'graded';
export type ShowAnswers = 'after_pass' | 'after_close' | 'never';

export const TEST_QUESTION_TYPES: { value: TestQuestionType; label: string; hint: string }[] = [
  { value: 'single', label: 'Single choice', hint: 'One correct option' },
  { value: 'multi', label: 'Multiple select', hint: 'One or more correct options' },
  { value: 'true_false', label: 'True / False', hint: 'Statement is true or false' },
  { value: 'short', label: 'Short answer', hint: 'Written answer — AI suggests a score, you confirm' },
];

export interface Test {
  id: string;
  title: string;
  description: string | null;
  time_limit_min: number | null;
  pass_percent: number;
  unlock_rule: 'pass' | 'attempt';
  retake_cooldown_min: number;
  audience: 'all' | 'selected';
  shuffle: boolean;
  show_answers: ShowAnswers;
  is_required: boolean;
  status: TestStatus;
  starts_at: string | null;
  due_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export type TestInput = Omit<Test, 'id' | 'published_at' | 'created_at' | 'updated_at'>;

export interface TestOption {
  id: string;
  text: string;
}

export interface TestQuestion {
  id: string;
  test_id: string;
  type: TestQuestionType;
  question: string;
  options: TestOption[];
  points: number;
  partial_credit: boolean;
  sort_order: number;
}

/** Admin-only answer key. correct: "a" | ["a","c"] | true/false | "model answer" */
export interface TestQuestionKey {
  question_id: string;
  correct: string | string[] | boolean | null;
  explanation: string | null;
}

export type TestQuestionWithKey = TestQuestion & { key: TestQuestionKey | null };

export interface TestAttempt {
  id: string;
  test_id: string;
  user_id: string;
  attempt_no: number;
  status: AttemptStatus;
  started_at: string;
  deadline_at: string | null;
  submitted_at: string | null;
  score: number | null;
  max_score: number | null;
  percent: number | null;
  passed: boolean | null;
}

export type AnswerValue = string | string[] | boolean | null;

export interface TestAnswer {
  attempt_id: string;
  question_id: string;
  answer: AnswerValue;
  is_correct: boolean | null;
  points_awarded: number | null;
  ai_score: number | null;
  ai_feedback: string | null;
  feedback: string | null;
  graded_at: string | null;
}

export interface ReviewKey {
  question_id: string;
  correct: AnswerValue;
  explanation: string | null;
}

/** Learner's view of one test in "My tests". */
export interface MyTestSummary {
  test: Test;
  attempts: TestAttempt[];
  best: number | null;
  passed: boolean;
  completed: boolean;
  inProgress: TestAttempt | null;
  awaitingReview: boolean;
  pending: boolean;
}

export interface LearnerProfile {
  id: string;
  full_name: string | null;
  email: string;
  created_at: string;
  is_admin: boolean;
}

export function isAnswered(a: AnswerValue | undefined): boolean {
  if (a === null || a === undefined) return false;
  if (Array.isArray(a)) return a.length > 0;
  if (typeof a === 'string') return a.trim().length > 0;
  return true;
}
