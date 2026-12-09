import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { DailyCompletion, DailyItem, DailyPlan, DailyPlanWithItems, InterviewQuestion, LearnerProfile } from '../models';
import { computeStreak, dayViews, istDate } from '../utils/daily';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

const PLAN_SELECT = '*, items:daily_items(*)';
const sortItems = (plans: DailyPlanWithItems[]) =>
  plans.map((p) => ({ ...p, items: [...(p.items ?? [])].sort((a, b) => a.sort_order - b.sort_order) }));

@Injectable({ providedIn: 'root' })
export class DailyService {
  private db = inject(SupabaseService).client;
  private auth = inject(AuthService);

  // ---------- Learner state ----------
  readonly plans = signal<DailyPlanWithItems[]>([]);
  readonly completions = signal<DailyCompletion[]>([]);
  readonly loaded = signal(false);
  private loading: Promise<void> | null = null;

  readonly today = signal(istDate());
  readonly views = computed(() => dayViews(this.plans(), this.completions(), this.today()));
  readonly todayView = computed(() => this.views().find((v) => v.isToday) ?? null);
  readonly todayPending = computed(() => { const t = this.todayView(); return !!t && t.total > 0 && t.done < t.total; });
  readonly streak = computed(() => computeStreak(this.views()));
  readonly missedCount = computed(() => this.views().filter((v) => v.status === 'missed').length);

  constructor() {
    let previousUserId = this.auth.userId();
    effect(() => {
      const userId = this.auth.userId();
      if (userId === previousUserId) return;
      previousUserId = userId;
      this.plans.set([]);
      this.completions.set([]);
      this.loaded.set(false);
      this.loading = null;
    }, { allowSignalWrites: true });
  }

  ensureLoaded(): Promise<void> {
    if (this.loaded()) return Promise.resolve();
    this.loading ??= this.reload().finally(() => (this.loading = null));
    return this.loading;
  }

  /** Learners only: sync auto-completions, then load visible plans + own completions. */
  async reload(): Promise<void> {
    const uid = this.auth.userId();
    if (!uid || this.auth.isAdmin()) { this.loaded.set(true); return; }
    this.today.set(istDate());
    const sync = await this.db.rpc('sync_my_daily');
    if (sync.error) { console.error('[Daily] not available', sync.error); this.loaded.set(true); return; }
    const [plans, comps] = await Promise.all([
      this.db.from('daily_plans').select(PLAN_SELECT).order('day', { ascending: false }),
      this.db.from('daily_item_completions').select('*').eq('user_id', uid),
    ]);
    if (plans.error) throw plans.error;
    if (comps.error) throw comps.error;
    this.plans.set(sortItems(plans.data as DailyPlanWithItems[]));
    this.completions.set(comps.data as DailyCompletion[]);
    this.loaded.set(true);
  }

  completionOf(itemId: string): DailyCompletion | null {
    return this.completions().find((c) => c.item_id === itemId) ?? null;
  }

  async completeItem(itemId: string, response: string | null = null): Promise<void> {
    const { error } = await this.db.rpc('complete_daily_item', { p_item: itemId, p_response: response });
    if (error) throw error;
    await this.reload();
  }

  // ---------- Admin ----------
  async listPlans(): Promise<DailyPlanWithItems[]> {
    const { data, error } = await this.db.from('daily_plans').select(PLAN_SELECT).order('day', { ascending: false });
    if (error) throw error;
    return sortItems(data as DailyPlanWithItems[]);
  }

  async getPlan(id: string): Promise<DailyPlanWithItems | null> {
    const { data, error } = await this.db.from('daily_plans').select(PLAN_SELECT).eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? sortItems([data as DailyPlanWithItems])[0] : null;
  }

  async createPlan(day: string, title: string): Promise<DailyPlan> {
    const { data, error } = await this.db.from('daily_plans').insert({ day, title }).select().single();
    if (error) throw error;
    return data as DailyPlan;
  }

  async updatePlan(id: string, patch: Partial<Pick<DailyPlan, 'day' | 'title' | 'intro' | 'audience' | 'status'>>): Promise<DailyPlan> {
    const { data, error } = await this.db.from('daily_plans').update(patch).eq('id', id).select().single();
    if (error) throw error;
    return data as DailyPlan;
  }

  async deletePlan(id: string): Promise<void> {
    const { error } = await this.db.from('daily_plans').delete().eq('id', id);
    if (error) throw error;
  }

  async saveItem(planId: string, item: Partial<DailyItem> & { type: DailyItem['type']; title: string }, sortOrder: number): Promise<void> {
    const row = {
      type: item.type, ref_id: item.ref_id ?? null, title: item.title, instructions: item.instructions ?? null,
      content: item.content ?? null, video_id: item.video_id ?? null, requires_response: item.requires_response ?? false,
    };
    const { error } = item.id
      ? await this.db.from('daily_items').update(row).eq('id', item.id)
      : await this.db.from('daily_items').insert({ ...row, plan_id: planId, sort_order: sortOrder });
    if (error) throw error;
  }

  async deleteItem(id: string): Promise<void> {
    const { error } = await this.db.from('daily_items').delete().eq('id', id);
    if (error) throw error;
  }

  async reorderItems(ids: string[]): Promise<void> {
    const res = await Promise.all(ids.map((id, i) => this.db.from('daily_items').update({ sort_order: i + 1 }).eq('id', id)));
    const failed = res.find((r) => r.error);
    if (failed?.error) throw failed.error;
  }

  async getAssignees(planId: string): Promise<string[]> {
    const { data, error } = await this.db.from('daily_assignees').select('user_id').eq('plan_id', planId);
    if (error) throw error;
    return (data ?? []).map((r: { user_id: string }) => r.user_id);
  }

  async setAssignees(planId: string, userIds: string[]): Promise<void> {
    const current = new Set(await this.getAssignees(planId));
    const next = new Set(userIds);
    const add = [...next].filter((id) => !current.has(id)).map((user_id) => ({ plan_id: planId, user_id }));
    const remove = [...current].filter((id) => !next.has(id));
    if (add.length) { const { error } = await this.db.from('daily_assignees').insert(add); if (error) throw error; }
    if (remove.length) { const { error } = await this.db.from('daily_assignees').delete().eq('plan_id', planId).in('user_id', remove); if (error) throw error; }
  }

  async allCompletions(itemIds?: string[]): Promise<DailyCompletion[]> {
    let q = this.db.from('daily_item_completions').select('*');
    if (itemIds) { if (!itemIds.length) return []; q = q.in('item_id', itemIds); }
    const { data, error } = await q;
    if (error) throw error;
    return data as DailyCompletion[];
  }

  /** Titles/slugs for the topics, questions and tests referenced by items. */
  async lookups(items: DailyItem[]) {
    const ids = (t: DailyItem['type']) => [...new Set(items.filter((i) => i.type === t && i.ref_id).map((i) => i.ref_id!))];
    const [topics, questions, tests] = await Promise.all([
      ids('topic').length ? this.db.from('topics').select('id, slug, title').in('id', ids('topic')) : Promise.resolve({ data: [], error: null }),
      ids('question').length ? this.db.from('interview_questions').select('*').in('id', ids('question')) : Promise.resolve({ data: [], error: null }),
      ids('test').length ? this.db.from('tests').select('id, title, pass_percent, time_limit_min').in('id', ids('test')) : Promise.resolve({ data: [], error: null }),
    ]);
    return {
      topics: new Map(((topics.data ?? []) as { id: string; slug: string; title: string }[]).map((t) => [t.id, t])),
      questions: new Map(((questions.data ?? []) as InterviewQuestion[]).map((q) => [q.id, q])),
      tests: new Map(((tests.data ?? []) as { id: string; title: string; pass_percent: number; time_limit_min: number | null }[]).map((t) => [t.id, t])),
    };
  }

  async allAssignees(): Promise<{ plan_id: string; user_id: string }[]> {
    const { data, error } = await this.db.from('daily_assignees').select('plan_id, user_id');
    if (error) throw error;
    return data as { plan_id: string; user_id: string }[];
  }

  /** Which learners a plan applies to (mirrors is_daily_assigned in SQL). */
  assignedLearners(plan: DailyPlan, learners: LearnerProfile[], assignees: { plan_id: string; user_id: string }[]): LearnerProfile[] {
    const picked = new Set(assignees.filter((a) => a.plan_id === plan.id).map((a) => a.user_id));
    return learners.filter((l) => !l.is_admin && (picked.has(l.id) || (plan.audience === 'all' && istDate(l.created_at) <= plan.day)));
  }
}
