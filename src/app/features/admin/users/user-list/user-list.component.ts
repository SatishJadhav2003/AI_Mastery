import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/routes.const';
import { AdminUsersData, LearnerSummary } from '../../../../core/models';
import { AdminUsersService } from '../../../../core/services/admin-users.service';
import { ToastService } from '../../../../core/services/toast.service';
import { errorMessage } from '../../../../core/utils/error-message';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ProgressBarComponent } from '../../../../shared/components/progress-bar/progress-bar.component';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { AdminTabsComponent } from '../../admin-tabs/admin-tabs.component';

/** /admin/users — every learner with progress at a glance. */
@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, AdminTabsComponent, IconComponent, ProgressBarComponent, EmptyStateComponent, SkeletonComponent],
  template: `
    <app-admin-tabs />
    <div class="mb-6">
      <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">Learners</h1>
      <p class="mt-1 text-slate-500 dark:text-slate-400">Progress, tests and module access for everyone — admins included.</p>
    </div>

    @if (loading()) {
      <div class="space-y-2">@for (i of [1, 2, 3]; track i) { <app-skeleton class="h-24" rounded="card" /> }</div>
    } @else if (!summaries().length) {
      <app-empty-state icon="users" title="No learners yet" message="When friends sign up, they'll appear here. Give them module access to get started." />
    } @else {
      <input class="form-input mb-4" placeholder="Search by name or email…" [ngModel]="search()" (ngModelChange)="search.set($event)" aria-label="Search learners" />
      <ul class="space-y-2">
        @for (s of filtered(); track s.learner.id) {
          <li>
            <a [routerLink]="[routes.adminUsers, s.learner.id]" class="card block p-4 transition hover:border-primary/50">
              <div class="flex items-center gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-secondary text-xs font-bold text-white">{{ initials(s) }}</span>
                <div class="min-w-0 flex-1">
                  <p class="truncate font-semibold">{{ s.learner.full_name || 'No name' }}</p>
                  <p class="truncate text-xs text-slate-500 dark:text-slate-400">{{ s.learner.email }} · {{ s.lastActive ? 'active ' + (s.lastActive | date: 'MMM d') : 'never active' }}</p>
                </div>
                @if (s.learner.is_admin) {
                  <span class="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary-700 dark:text-primary-300">Admin</span>
                } @else if (s.modulesUnlocked === 0) {
                  <span class="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">No access</span>
                }
                <app-icon name="chevron-right" [size]="16" class="text-slate-400" />
              </div>
              <div class="mt-3 flex items-center gap-3">
                <div class="flex-1"><app-progress-bar [value]="s.percent" size="sm" /></div>
                <span class="font-mono text-xs text-slate-500 dark:text-slate-400">{{ s.topicsCompleted }}/{{ s.topicsAvailable }} topics</span>
              </div>
              <p class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                @if (!s.learner.is_admin) { <span>🔥 {{ s.streak }} streak · {{ s.dailyDone }}/{{ s.dailyTotal }} daily</span> }
                <span>🔓 {{ s.modulesUnlocked }}/{{ s.modulesPublished }} modules</span>
                <span>📝 {{ s.testsPassed }}/{{ s.testsTaken }} tests passed</span>
                <span>🎤 {{ s.answered }} answers</span>
                @if (s.avgAi !== null) { <span>🤖 avg {{ s.avgAi }}/10</span> }
              </p>
            </a>
          </li>
        }
      </ul>
    }
  `,
})
export class UserListComponent implements OnInit {
  private users = inject(AdminUsersService);
  private toast = inject(ToastService);
  readonly routes = APP_ROUTES;
  readonly loading = signal(true);
  readonly data = signal<AdminUsersData | null>(null);
  readonly search = signal('');

  readonly summaries = computed<LearnerSummary[]>(() => {
    const d = this.data();
    return d ? d.learners.map((l) => this.users.summary(d, l)) : [];
  });
  readonly filtered = computed(() => {
    const t = this.search().trim().toLowerCase();
    return this.summaries().filter((s) => !t || `${s.learner.full_name ?? ''} ${s.learner.email}`.toLowerCase().includes(t));
  });

  initials(s: LearnerSummary) {
    return (s.learner.full_name || s.learner.email).split(/[\s@]+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
  }

  async ngOnInit() {
    try {
      this.data.set(await this.users.load());
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load learners' });
    } finally {
      this.loading.set(false);
    }
  }
}
