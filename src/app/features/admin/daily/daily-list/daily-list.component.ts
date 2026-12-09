import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/routes.const';
import { DailyPlanWithItems } from '../../../../core/models';
import { DailyService } from '../../../../core/services/daily.service';
import { ToastService } from '../../../../core/services/toast.service';
import { istDate } from '../../../../core/utils/daily';
import { errorMessage } from '../../../../core/utils/error-message';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { AdminTabsComponent } from '../../admin-tabs/admin-tabs.component';

/** /admin/daily — plan the daily tasks. */
@Component({
  selector: 'app-daily-list',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, AdminTabsComponent, IconComponent, ModalComponent, EmptyStateComponent, SkeletonComponent],
  template: `
    <app-admin-tabs />
    <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold tracking-tight sm:text-3xl">Daily tasks</h1>
        <p class="mt-1 text-slate-500 dark:text-slate-400">Topics, questions, tests or your own content — several tasks per day for different learners if you like.</p>
      </div>
      <button type="button" class="btn-primary" (click)="openNew()"><app-icon name="plus" [size]="16" /> New daily task</button>
    </div>

    @if (loading()) {
      <div class="space-y-2">@for (i of [1, 2, 3]; track i) { <app-skeleton class="h-16" rounded="card" /> }</div>
    } @else if (!plans().length) {
      <app-empty-state icon="calendar" title="No daily tasks yet" message="Create today's task — pick a topic, an interview question, a test, or write something new.">
        <button type="button" class="btn-primary" (click)="openNew()"><app-icon name="plus" [size]="16" /> Create today's task</button>
      </app-empty-state>
    } @else {
      @for (group of groups(); track group.label) {
        @if (group.plans.length) {
          <h2 class="mb-2 mt-6 text-sm font-semibold text-slate-500 dark:text-slate-400">{{ group.label }}</h2>
          <ul class="space-y-2">
            @for (p of group.plans; track p.id) {
              <li>
                <a [routerLink]="[routes.adminDaily, p.id]" class="card flex items-center gap-4 p-4 transition hover:border-primary/50"
                   [class]="p.day === today ? 'border-primary/50' : ''">
                  <span class="flex w-14 shrink-0 flex-col items-center rounded-control bg-slate-100 py-1.5 dark:bg-white/5">
                    <span class="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">{{ p.day | date: 'MMM' }}</span>
                    <span class="font-mono text-lg font-bold leading-none">{{ p.day | date: 'd' }}</span>
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate font-semibold">{{ p.title }}</span>
                    <span class="text-xs text-slate-500 dark:text-slate-400">
                      {{ p.day | date: 'EEEE' }} · {{ p.items.length }} item{{ p.items.length === 1 ? '' : 's' }} · {{ p.audience === 'all' ? 'All learners' : (assigneeCount(p.id) + ' selected learner' + (assigneeCount(p.id) === 1 ? '' : 's')) }}
                    </span>
                  </span>
                  <span class="rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                        [class]="p.status === 'published' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'">{{ p.status }}</span>
                </a>
              </li>
            }
          </ul>
        }
      }
    }

    <app-modal [open]="newOpen()" title="New daily task" (closed)="newOpen.set(false)">
      <div class="space-y-4">
        <div>
          <label class="form-label" for="dDay">Day</label>
          <input id="dDay" type="date" class="form-input" [ngModel]="newDay()" (ngModelChange)="newDay.set($event)" />
          @if (sameDayCount()) {
            <p class="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              This day already has {{ sameDayCount() }} task(s). That's fine — give this one to different learners (or the same ones) in its settings.
            </p>
          }
        </div>
        <div>
          <label class="form-label" for="dTitle">Title</label>
          <input id="dTitle" class="form-input" placeholder="e.g. Embeddings day" [ngModel]="newTitle()" (ngModelChange)="newTitle.set($event)" />
        </div>
      </div>
      <div modal-footer class="flex gap-2">
        <button type="button" class="btn-ghost" (click)="newOpen.set(false)">Cancel</button>
        <button type="button" class="btn-primary" (click)="create()" [disabled]="busy() || !newDay() || !newTitle().trim()">Create &amp; add items</button>
      </div>
    </app-modal>
  `,
})
export class DailyListComponent implements OnInit {
  private dailyService = inject(DailyService);
  private toast = inject(ToastService);
  private router = inject(Router);
  readonly routes = APP_ROUTES;
  readonly today = istDate();
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly plans = signal<DailyPlanWithItems[]>([]);
  readonly assignees = signal<{ plan_id: string; user_id: string }[]>([]);
  readonly newOpen = signal(false);
  readonly newDay = signal(this.today);
  readonly newTitle = signal('');

  readonly sameDayCount = computed(() => this.plans().filter((p) => p.day === this.newDay()).length);
  readonly groups = computed(() => [
    { label: 'Today', plans: this.plans().filter((p) => p.day === this.today) },
    { label: 'Upcoming', plans: this.plans().filter((p) => p.day > this.today).reverse() },
    { label: 'Past', plans: this.plans().filter((p) => p.day < this.today) },
  ]);

  async ngOnInit() {
    try {
      const [plans, assignees] = await Promise.all([this.dailyService.listPlans(), this.dailyService.allAssignees()]);
      this.plans.set(plans);
      this.assignees.set(assignees);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load daily tasks' });
    } finally {
      this.loading.set(false);
    }
  }

  assigneeCount(planId: string) {
    return this.assignees().filter((a) => a.plan_id === planId).length;
  }

  openNew() {
    this.newDay.set(this.today);
    this.newTitle.set('');
    this.newOpen.set(true);
  }

  async create() {
    this.busy.set(true);
    try {
      const p = await this.dailyService.createPlan(this.newDay(), this.newTitle().trim());
      this.newOpen.set(false);
      await this.router.navigate([APP_ROUTES.adminDaily, p.id]);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not create' });
    } finally {
      this.busy.set(false);
    }
  }
}
