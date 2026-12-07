import { Difficulty } from './content.model';

export type QuestionType = 'concept' | 'scenario' | 'coding' | 'system-design';
export type SelfRating = 'needs_work' | 'okay' | 'nailed';
export type ReviewRating = 'needs_work' | 'okay' | 'strong';

export const QUESTION_TYPES: QuestionType[] = ['concept', 'scenario', 'coding', 'system-design'];

export const SELF_RATINGS: { value: SelfRating; label: string; emoji: string }[] = [
  { value: 'needs_work', label: 'Needs work', emoji: '😕' },
  { value: 'okay', label: 'Okay', emoji: '🙂' },
  { value: 'nailed', label: 'Nailed it', emoji: '💪' },
];

export const REVIEW_RATINGS: { value: ReviewRating; label: string }[] = [
  { value: 'needs_work', label: 'Needs work' },
  { value: 'okay', label: 'Okay' },
  { value: 'strong', label: 'Strong' },
];

export interface InterviewQuestion {
  id: string;
  topic_id: string;
  question: string;
  answer: string;
  difficulty: Difficulty;
  type: QuestionType;
  tags: string[];
  note: string | null;
  sort_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export type QuestionInput = Pick<InterviewQuestion, 'question' | 'answer' | 'difficulty' | 'type' | 'tags' | 'note' | 'is_published'>;

export interface UserAnswer {
  user_id: string;
  question_id: string;
  answer_text: string;
  self_rating: SelfRating | null;
  revealed_at: string | null;
  submitted_for_review_at: string | null;
  updated_at: string;
}

export interface AnswerReview {
  user_id: string;
  question_id: string;
  reviewer_id: string | null;
  feedback: string;
  rating: ReviewRating;
  reviewed_at: string;
  seen_at: string | null;
}

export interface AiFeedback {
  user_id: string;
  question_id: string;
  score: number;
  strengths: string[];
  gaps: string[];
  improved_answer: string;
  answer_snapshot: string;
  model: string | null;
  created_at: string;
}

/** Everything the learner has for one question. */
export interface QuestionState {
  answer: UserAnswer | null;
  review: AnswerReview | null;
  ai: AiFeedback | null;
  bookmarked: boolean;
}

export type QuestionStatus = 'not_started' | 'viewed' | 'attempted' | 'awaiting_review' | 'reviewed';

export const STATUS_LABELS: Record<QuestionStatus, string> = {
  not_started: 'Not started',
  viewed: 'Viewed',
  attempted: 'Attempted',
  awaiting_review: 'Awaiting review',
  reviewed: 'Reviewed',
};

export function questionStatus(s: QuestionState | undefined): QuestionStatus {
  const a = s?.answer;
  if (!a) return 'not_started';
  if (a.submitted_for_review_at) {
    const reviewedAt = s?.review?.reviewed_at;
    return reviewedAt && reviewedAt >= a.submitted_for_review_at ? 'reviewed' : 'awaiting_review';
  }
  if (a.answer_text.trim()) return 'attempted';
  return a.revealed_at ? 'viewed' : 'not_started';
}

/** Admin review-queue row (answer + learner + question). */
export interface ReviewQueueItem extends UserAnswer {
  profile: { full_name: string | null; email: string } | null;
  question: Pick<InterviewQuestion, 'id' | 'question' | 'answer' | 'topic_id' | 'difficulty' | 'type'> | null;
  review: AnswerReview | null;
  ai: AiFeedback | null;
}
