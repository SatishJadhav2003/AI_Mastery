export type DailyItemType = 'topic' | 'question' | 'test' | 'custom';

export const DAILY_ITEM_TYPES: { value: DailyItemType; label: string; icon: 'book' | 'mic' | 'clipboard' | 'notes' }[] = [
  { value: 'topic', label: 'Topic', icon: 'book' },
  { value: 'question', label: 'Interview question', icon: 'mic' },
  { value: 'test', label: 'Test', icon: 'clipboard' },
  { value: 'custom', label: 'Custom content', icon: 'notes' },
];

export interface DailyPlan {
  id: string;
  day: string; // YYYY-MM-DD (India time)
  title: string;
  intro: string | null;
  audience: 'all' | 'selected';
  status: 'draft' | 'published';
  published_at: string | null;
  created_at: string;
}

export interface DailyItem {
  id: string;
  plan_id: string;
  type: DailyItemType;
  ref_id: string | null;
  title: string;
  instructions: string | null;
  content: string | null;
  video_id: string | null;
  requires_response: boolean;
  sort_order: number;
}

export type DailyPlanWithItems = DailyPlan & { items: DailyItem[] };

export interface DailyCompletion {
  item_id: string;
  user_id: string;
  completed_at: string;
  response: string | null;
}

export type DayStatus = 'done' | 'late' | 'in_progress' | 'missed' | 'today';

/** One calendar day for a learner — may combine several daily tasks assigned to them. */
export interface DayView {
  day: string;
  /** Every task this learner has on that day (usually one). */
  plans: DailyPlanWithItems[];
  /** Combined view: titles joined, all items together (handy for banners/summaries). */
  plan: DailyPlanWithItems;
  done: number;
  total: number;
  status: DayStatus;
  isToday: boolean;
}

export interface Streak {
  current: number;
  best: number;
}
