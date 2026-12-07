import { Topic } from '../models';

export interface ProgressStats {
  total: number;
  completed: number;
  percent: number;
}

export function progressStats(topics: Topic[], isCompleted: (id: string) => boolean): ProgressStats {
  const total = topics.length;
  const completed = topics.filter((t) => isCompleted(t.id)).length;
  return { total, completed, percent: total ? Math.round((completed / total) * 100) : 0 };
}
