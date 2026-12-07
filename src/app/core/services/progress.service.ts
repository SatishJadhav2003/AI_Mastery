import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { TopicProgress } from '../models';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

/** Current user's per-topic progress (completed + last viewed), cached in a signal. */
@Injectable({ providedIn: 'root' })
export class ProgressService {
  private db = inject(SupabaseService).client;
  private auth = inject(AuthService);

  /** topic_id → progress row */
  readonly progress = signal<Map<string, TopicProgress>>(new Map());
  readonly loaded = signal(false);
  private loading: Promise<void> | null = null;

  /** Most recently opened topic id ("continue where you left off"). */
  readonly lastViewedTopicId = computed(() => {
    let latest: TopicProgress | null = null;
    for (const p of this.progress().values()) {
      if (!latest || p.last_viewed_at > latest.last_viewed_at) latest = p;
    }
    return latest?.topic_id ?? null;
  });

  constructor() {
    // Reset cache when the user changes (logout / another login).
    // Reset cached data only when a *different* user signs in/out.
    // (Skips the first run so it can't wipe data that a page already loaded.)
    let previousUserId = this.auth.userId();
    effect(() => {
      const userId = this.auth.userId();
      if (userId === previousUserId) return;
      previousUserId = userId;
      this.progress.set(new Map());
      this.loaded.set(false);
      this.loading = null;
    }, { allowSignalWrites: true });
  }

  isCompleted(topicId: string): boolean {
    return !!this.progress().get(topicId)?.completed_at;
  }

  /** Loads once per session; call freely. */
  ensureLoaded(): Promise<void> {
    if (this.loaded()) return Promise.resolve();
    this.loading ??= this.load().finally(() => (this.loading = null));
    return this.loading;
  }

  private async load(): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId) return;
    const { data, error } = await this.db
      .from('user_topic_progress')
      .select('topic_id, completed_at, last_viewed_at')
      .eq('user_id', userId);
    if (error) throw error;
    this.progress.set(new Map((data ?? []).map((p) => [p.topic_id, p as TopicProgress])));
    this.loaded.set(true);
  }

  /** Record that the user opened a topic. Fire-and-forget; failures are only logged. */
  async markViewed(topicId: string): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId) return;
    const now = new Date().toISOString();
    const existing = this.progress().get(topicId);
    this.patch(topicId, { topic_id: topicId, completed_at: existing?.completed_at ?? null, last_viewed_at: now });

    const { error } = await this.db
      .from('user_topic_progress')
      .upsert({ user_id: userId, topic_id: topicId, last_viewed_at: now }, { onConflict: 'user_id,topic_id' });
    if (error) console.error('[Progress] markViewed failed', error);
  }

  /** Toggle completion. Optimistic; reverts and throws on failure. */
  async setCompleted(topicId: string, completed: boolean): Promise<void> {
    const userId = this.auth.user()?.id;
    if (!userId) throw new Error('Not signed in');
    const before = this.progress().get(topicId);
    const now = new Date().toISOString();
    const completed_at = completed ? now : null;
    this.patch(topicId, { topic_id: topicId, completed_at, last_viewed_at: before?.last_viewed_at ?? now });

    const { error } = await this.db
      .from('user_topic_progress')
      .upsert({ user_id: userId, topic_id: topicId, completed_at, last_viewed_at: before?.last_viewed_at ?? now }, { onConflict: 'user_id,topic_id' });
    if (error) {
      if (before) this.patch(topicId, before);
      else this.progress.update((m) => { const n = new Map(m); n.delete(topicId); return n; });
      throw error;
    }
  }

  private patch(topicId: string, row: TopicProgress) {
    this.progress.update((m) => new Map(m).set(topicId, row));
  }
}
