import { DailyCompletion, DailyPlanWithItems, DayView, Streak } from '../models';

export const APP_TIME_ZONE = 'Asia/Kolkata';

/** YYYY-MM-DD for a moment in India time (the app's "day"). */
export function istDate(d: Date | string = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(typeof d === 'string' ? new Date(d) : d);
}

/** Status of each day for one learner. Several tasks on the same day are combined into one day. */
export function dayViews(plans: DailyPlanWithItems[], completions: DailyCompletion[], today = istDate()): DayView[] {
  const byItem = new Map(completions.map((c) => [c.item_id, c]));
  const byDay = new Map<string, DailyPlanWithItems[]>();
  for (const p of plans) byDay.set(p.day, [...(byDay.get(p.day) ?? []), p]);
  return [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([day, dayPlans]) => {
    const sorted = [...dayPlans].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const plan: DailyPlanWithItems = {
      ...sorted[0],
      title: sorted.map((p) => p.title).join(' · '),
      items: sorted.flatMap((p) => p.items),
    };
    const total = plan.items.length;
    const comps = plan.items.map((i) => byItem.get(i.id)).filter((c): c is DailyCompletion => !!c);
    const done = comps.length;
    const onTime = comps.every((c) => istDate(c.completed_at) <= day);
    const isToday = day === today;
    let status: DayView['status'];
    if (total > 0 && done === total) status = onTime ? 'done' : 'late';
    else if (isToday) status = done ? 'in_progress' : 'today';
    else status = 'missed';
    return { day, plans: sorted, plan, done, total, status, isToday };
  });
}

/**
 * Streak = consecutive task days completed ON TIME (days without a task don't break it).
 * Today's unfinished task doesn't break the streak yet.
 */
export function computeStreak(views: DayView[]): Streak {
  const asc = [...views].filter((v) => v.total > 0).sort((a, b) => a.day.localeCompare(b.day));
  let best = 0, run = 0;
  for (const v of asc) {
    if (v.status === 'done') { run++; best = Math.max(best, run); }
    else if (v.isToday) { /* still time today */ }
    else run = 0;
  }
  return { current: run, best };
}
