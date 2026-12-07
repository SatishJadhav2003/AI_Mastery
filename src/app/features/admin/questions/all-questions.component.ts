import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { InterviewQuestion } from '../../../core/models';
import { CatalogService } from '../../../core/services/catalog.service';
import { InterviewService } from '../../../core/services/interview.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/error-message';
import { DifficultyBadgeComponent } from '../../../shared/components/difficulty-badge/difficulty-badge.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { AdminTabsComponent } from '../admin-tabs/admin-tabs.component';

/** /admin/questions — every question across topics, with quick publish. */
@Component({
  selector: 'app-all-questions',
  standalone: true,
  imports: [FormsModule, RouterLink, AdminTabsComponent, IconComponent, DifficultyBadgeComponent, EmptyStateComponent, SkeletonComponent],
  template: `
    <app-admin-tabs />
    <div class="mb-6">
      <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">All interview questions</h1>
      <p class="mt-1 text-slate-500 dark:text-slate-400">Add or edit questions inside each topic's editor.</p>
    </div>

    <div class="card mb-4 grid gap-2 p-3 sm:grid-cols-[1fr_auto_auto]">
      <input class="form-input" placeholder="Search questions…" [ngModel]="search()" (ngModelChange)="search.set($event)" aria-label="Search" />
      <select class="form-input" [ngModel]="topicId()" (ngModelChange)="topicId.set($event)" aria-label="Topic">
        <option value="">All topics</option>
        @for (t of topics(); track t.id) { <option [value]="t.id">{{ t.title }}</option> }
      </select>
      <select class="form-input" [ngModel]="published()" (ngModelChange)="published.set($event)" aria-label="Status">
        <option value="">Published + drafts</option><option value="yes">Published</option><option value="no">Drafts</option>
      </select>
    </div>

    @if (loading()) {
      <div class="space-y-2">@for (i of [1, 2, 3]; track i) { <app-skeleton class="h-16" rounded="card" /> }</div>
    } @else if (!interview.questions().length) {
      <app-empty-state icon="mic" title="No questions yet" message="Open a topic in Content and use “Add question” at the bottom of the editor.">
        <a [routerLink]="routes.admin" class="btn-primary">Go to content</a>
      </app-empty-state>
    } @else {
      <p class="mb-2 font-mono text-xs text-slate-500 dark:text-slate-400">{{ filtered().length }} questions</p>
      <ul class="card divide-y divide-slate-200 overflow-hidden dark:divide-surface-dark-border">
        @for (q of filtered(); track q.id) {
          <li class="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
            <div class="min-w-0 flex-1">
              <p class="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">{{ topicTitle(q.topic_id) }}</p>
              <p class="line-clamp-2 text-sm font-medium">{{ q.question }}</p>
              <div class="mt-1 flex items-center gap-2"><app-difficulty-badge [level]="q.difficulty" /><span class="font-mono text-[11px] text-slate-500 dark:text-slate-400">{{ q.type }}</span></div>
            </div>
            <div class="flex items-center gap-1">
              <button type="button" class="rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold uppercase"
                      [class]="q.is_published ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'"
                      (click)="togglePublish(q)" title="Click to toggle">{{ q.is_published ? 'published' : 'draft' }}</button>
              <a [routerLink]="routes.adminReviews" [queryParams]="{ question: q.id }" class="btn-ghost px-2 py-1 text-xs">Answers</a>
              <a [routerLink]="[routes.adminTopic, q.topic_id]" class="btn-ghost p-1.5" aria-label="Edit in topic"><app-icon name="edit" [size]="14" /></a>
            </div>
          </li>
        }
      </ul>
    }
  `,
})
export class AllQuestionsComponent implements OnInit {
  readonly interview = inject(InterviewService);
  private catalog = inject(CatalogService);
  private toast = inject(ToastService);
  readonly routes = APP_ROUTES;
  readonly loading = signal(true);
  readonly search = signal('');
  readonly topicId = signal('');
  readonly published = signal('');

  readonly topics = computed(() => this.catalog.modules().flatMap((m) => m.topics));
  private readonly topicNames = computed(() => new Map(this.catalog.modules().flatMap((m) => m.topics.map((t) => [t.id, `${m.title} · ${t.title}`] as const))));

  readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    return this.interview.questions().filter((q) =>
      (!this.topicId() || q.topic_id === this.topicId()) &&
      (!this.published() || q.is_published === (this.published() === 'yes')) &&
      (!term || q.question.toLowerCase().includes(term)));
  });

  topicTitle(id: string) { return this.topicNames().get(id) ?? ''; }

  async ngOnInit() {
    try {
      await Promise.all([this.catalog.ensureLoaded(), this.interview.ensureQuestionsLoaded()]);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load questions' });
    } finally {
      this.loading.set(false);
    }
  }

  async togglePublish(q: InterviewQuestion) {
    try {
      await this.interview.updateQuestion(q.id, { is_published: !q.is_published });
      await this.interview.ensureQuestionsLoaded();
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not update' });
    }
  }
}
