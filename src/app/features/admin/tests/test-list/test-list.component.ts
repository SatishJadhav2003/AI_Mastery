import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/routes.const';
import { Test } from '../../../../core/models';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { TestService } from '../../../../core/services/test.service';
import { ToastService } from '../../../../core/services/toast.service';
import { errorMessage } from '../../../../core/utils/error-message';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { AdminTabsComponent } from '../../admin-tabs/admin-tabs.component';

/** /admin/tests */
@Component({
  selector: 'app-test-list',
  standalone: true,
  imports: [DatePipe, RouterLink, AdminTabsComponent, IconComponent, EmptyStateComponent, SkeletonComponent],
  template: `
    <app-admin-tabs />
    <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">Tests</h1>
        <p class="mt-1 text-slate-500 dark:text-slate-400">Required tests lock learning content until learners pass.</p>
      </div>
      <button type="button" class="btn-primary" (click)="create()" [disabled]="busy()"><app-icon name="plus" [size]="16" /> New test</button>
    </div>

    @if (loading()) {
      <div class="space-y-2">@for (i of [1, 2]; track i) { <app-skeleton class="h-20" rounded="card" /> }</div>
    } @else {
      <ul class="space-y-2">
        @for (t of tests(); track t.id) {
          <li class="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <a [routerLink]="[routes.adminTests, t.id]" class="min-w-0 flex-1">
              <span class="flex flex-wrap items-center gap-2">
                <span class="font-semibold hover:text-primary-600 dark:hover:text-primary-400">{{ t.title }}</span>
                <span class="rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase" [class]="statusTone[t.status]">{{ t.status }}</span>
              </span>
              <span class="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                {{ t.audience === 'all' ? 'All learners' : 'Selected learners' }} · {{ t.is_required ? 'Required' : 'Optional' }} · pass {{ t.pass_percent }}%
                @if (t.time_limit_min) { · {{ t.time_limit_min }} min }
                @if (t.published_at) { · published {{ t.published_at | date: 'MMM d' }} }
              </span>
            </a>
            <div class="flex items-center gap-1">
              <a [routerLink]="[routes.adminTests, t.id, 'results']" class="btn-ghost px-3 py-1.5 text-xs">Results</a>
              <a [routerLink]="[routes.adminTests, t.id]" class="btn-ghost p-1.5" aria-label="Edit test"><app-icon name="edit" [size]="15" /></a>
              <button type="button" class="btn-ghost p-1.5 hover:!text-rose-500" (click)="remove(t)" aria-label="Delete test"><app-icon name="trash" [size]="15" /></button>
            </div>
          </li>
        } @empty {
          <app-empty-state icon="clipboard" title="No tests yet" message="Create a test, add questions, choose who takes it, then publish.">
            <button type="button" class="btn-primary" (click)="create()"><app-icon name="plus" [size]="16" /> Create first test</button>
          </app-empty-state>
        }
      </ul>
    }
  `,
})
export class TestListComponent implements OnInit {
  private testService = inject(TestService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);
  readonly routes = APP_ROUTES;
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly tests = signal<Test[]>([]);
  readonly statusTone: Record<string, string> = {
    draft: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    published: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    closed: 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400',
  };

  async ngOnInit() {
    try {
      this.tests.set(await this.testService.listTests());
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load tests' });
    } finally {
      this.loading.set(false);
    }
  }

  async create() {
    this.busy.set(true);
    try {
      const t = await this.testService.createTest({ title: 'Untitled test' });
      await this.router.navigate([APP_ROUTES.adminTests, t.id]);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not create test' });
    } finally {
      this.busy.set(false);
    }
  }

  async remove(t: Test) {
    const ok = await this.confirm.ask({ title: 'Delete test?', message: `"${t.title}", its questions and every learner attempt will be permanently deleted.`, confirmText: 'Delete', danger: true });
    if (!ok) return;
    try {
      await this.testService.deleteTest(t.id);
      this.tests.update((l) => l.filter((x) => x.id !== t.id));
      this.toast.success('Test deleted');
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not delete' });
    }
  }
}
