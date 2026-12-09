import { ModuleWithTopics } from './content.model';
import { DailyCompletion, DailyPlanWithItems } from './daily.model';
import { LearnerProfile, Test, TestAttempt } from './test.model';

export interface ModuleAccess {
  user_id: string;
  module_id: string;
  source: 'manual' | 'auto';
  granted_at: string;
}

export interface ProgressRow {
  user_id: string;
  topic_id: string;
  completed_at: string | null;
  last_viewed_at: string;
}

export interface AnswerRow {
  user_id: string;
  question_id: string;
  answer_text: string;
  self_rating: string | null;
  submitted_for_review_at: string | null;
  updated_at: string;
}

/** Everything the admin Users pages need, loaded in one go. */
export interface AdminUsersData {
  learners: LearnerProfile[];
  modules: ModuleWithTopics[];
  access: ModuleAccess[];
  progress: ProgressRow[];
  tests: Test[];
  attempts: TestAttempt[];
  answers: AnswerRow[];
  aiScores: { user_id: string; score: number }[];
  dailyPlans: DailyPlanWithItems[];
  dailyAssignees: { plan_id: string; user_id: string }[];
  dailyCompletions: DailyCompletion[];
}

export interface ModuleProgressForUser {
  module: ModuleWithTopics;
  access: ModuleAccess | null;
  publishedTopics: number;
  completed: number;
  percent: number;
}

export interface LearnerSummary {
  learner: LearnerProfile;
  modulesUnlocked: number;
  modulesPublished: number;
  topicsCompleted: number;
  topicsAvailable: number;
  percent: number;
  testsPassed: number;
  testsTaken: number;
  answered: number;
  awaitingReview: number;
  avgAi: number | null;
  lastActive: string | null;
  streak: number;
  bestStreak: number;
  dailyDone: number;
  dailyMissed: number;
  dailyTotal: number;
}
