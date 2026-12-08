import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { MyTestSummary } from '../../../core/models';
import { TestService } from '../../../core/services/test.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/error-message';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';

/** /tests — the learner's tests. */
@Component({
  selector: 'app-my-tests',
  standalone: true,
  imports: [DatePipe, RouterLink, IconComponent, EmptyStateComponent, SkeletonComponent],
  template: `
    <div class="mb-6">
      <p class="font-mono text-xs uppercase tracking-widest text-primary-600 dark:text-primary-400">assessments</p>
      <h1 class="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">My tests</h1>
      <p class="mt-1 text-slate-500 dark:text-slate-400">Pass required tests to keep learning.</p>
    </div>

    @if (loading()) {
      <div class="space-y-2">@for (i of [1, 2]; track i) { <app-skeleton class="h-20" rounded="card" /> }</div>
    } @else {
      <ul class="space-y-2">
        @for (s of tests(); track s.test.id) {
          <li>
            <a [routerLink]="[routes.tests, s.test.id]" class="card flex items-center gap-4 p-4 transition hover:border-primary/50"
               [class]="s.pending ? 'border-amber-500/50' : ''">
              <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-card"
                    [class]="s.passed ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : s.pending ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' : 'bg-primary/10 text-primary-600 dark:text-primary-300'">
                <app-icon [name]="s.passed ? 'check-circle' : 'clipboard'" [size]="20" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate font-semibold">{{ s.test.title }}</span>
                <span class="mt-0.5 flex flex-wrap gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                  @if (s.pending) { <span class="font-semibold text-amber-600 dark:text-amber-400">Required — pass to unlock content</span> }
                  @else if (s.passed) { <span class="font-medium text-emerald-600 dark:text-emerald-400">Passed</span> }
                  @else if (s.awaitingReview) { <span class="font-medium text-amber-600 dark:text-amber-400">Waiting for review</span> }
                  @else if (s.attempts.length) { <span>Not passed yet</span> }
                  @else { <span>Not started</span> }
                  @if (s.best !== null) { <span>· best {{ s.best }}%</span> }
                  <span>· pass mark {{ s.test.pass_percent }}%</span>
                  @if (s.test.due_at) { <span>· due {{ s.test.due_at | date: 'MMM d' }}</span> }
                </span>
              </span>
              <app-icon name="chevron-right" [size]="18" class="text-slate-400" />
            </a>
          </li>
        } @empty {
          <app-empty-state icon="clipboard" title="No tests yet" message="When a test is assigned to you, it will show up here." />
        }
      </ul>
    }
  `,
})
export class MyTestsComponent implements OnInit {
  private testService = inject(TestService);
  private toast = inject(ToastService);
  readonly routes = APP_ROUTES;
  readonly loading = signal(true);
  readonly tests = signal<MyTestSummary[]>([]);

  async ngOnInit() {
    try {
      this.tests.set(await this.testService.myTests());
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load tests' });
    } finally {
      this.loading.set(false);
    }
  }
}
