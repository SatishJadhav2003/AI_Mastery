import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { ModuleWithTopics, Topic } from '../models';
import { SupabaseService } from './supabase.service';

export interface LockedModule {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  topic_count: number;
}
import { AuthService } from './auth.service';
import { ContentService } from './content.service';

/**
 * Cached list of modules + topics shared by Dashboard, Topics and Topic pages.
 * Admin pages call invalidate() after changes.
 */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private content = inject(ContentService);
  private auth = inject(AuthService);
  private db = inject(SupabaseService).client;

  readonly modules = signal<ModuleWithTopics[]>([]);
  readonly loaded = signal(false);
  /** Published modules this learner can't open yet (titles only). */
  readonly lockedModules = signal<LockedModule[]>([]);
  private inflight: Promise<void> | null = null;

  /** Published modules, each with only published topics — what learners see. */
  readonly publicModules = computed(() =>
    this.modules()
      .filter((m) => m.is_published)
      .map((m) => ({ ...m, topics: m.topics.filter((t) => t.is_published) }))
      .filter((m) => m.topics.length > 0),
  );

  /** Every public topic in reading order (module order, then topic order). */
  readonly orderedTopics = computed<Topic[]>(() => this.publicModules().flatMap((m) => m.topics));

  constructor() {
    // Reset cached data only when a *different* user signs in/out.
    // (Skips the first run so it can't wipe data that a page already loaded.)
    let previousUserId = this.auth.userId();
    effect(() => {
      const userId = this.auth.userId();
      if (userId === previousUserId) return;
      previousUserId = userId;
      this.invalidate();
    }, { allowSignalWrites: true });
  }

  ensureLoaded(): Promise<void> {
    if (this.loaded()) return Promise.resolve();
    this.inflight ??= Promise.all([this.content.getModulesWithTopics(), this.loadLocked()])
      .then(([m, locked]) => {
        this.modules.set(m);
        this.lockedModules.set(locked);
        this.loaded.set(true);
      })
      .finally(() => (this.inflight = null));
    return this.inflight;
  }

  private async loadLocked(): Promise<LockedModule[]> {
    const { data, error } = await this.db.rpc('my_locked_modules');
    if (error) return []; // function not installed yet → just no teasers
    return (data ?? []) as LockedModule[];
  }

  /** Reload and return modules that became visible since before (e.g. auto-unlocked). */
  async refreshAndDiff(): Promise<ModuleWithTopics[]> {
    const before = new Set(this.publicModules().map((m) => m.id));
    this.invalidate();
    await this.ensureLoaded();
    return this.publicModules().filter((m) => !before.has(m.id));
  }

  invalidate() {
    this.loaded.set(false);
    this.modules.set([]);
    this.lockedModules.set([]);
    this.inflight = null;
  }

  moduleOf(topic: Topic) {
    return this.modules().find((m) => m.id === topic.module_id) ?? null;
  }

  neighbours(topicId: string): { prev: Topic | null; next: Topic | null } {
    const list = this.orderedTopics();
    const i = list.findIndex((t) => t.id === topicId);
    if (i === -1) return { prev: null, next: null };
    return { prev: list[i - 1] ?? null, next: list[i + 1] ?? null };
  }
}
