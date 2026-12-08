import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { Test, TestAttempt } from '../../../core/models';
import { CooldownError, TestService } from '../../../core/services/test.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/error-message';
import { formatDuration } from '../../../core/utils/time';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MarkdownViewerComponent } from '../../../shared/components/markdown-viewer/markdown-viewer.component';
import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';

/** /tests/:id — test intro. Doubles as the lock screen when the test is required and not yet passed. */
@Component({
  selector: 'app-test-overview',
  standalone: true,
  imports: [DatePipe, RouterLink, IconComponent, MarkdownViewerComponent, SkeletonComponent, EmptyStateComponent],
  templateUrl: './test-overview.component.html',
})
export class TestOverviewComponent {
  private tests = inject(TestService);
  private toast = inject(ToastService);
  private router = inject(Router);
  readonly routes = APP_ROUTES;

  readonly id = input.required<string>();
  readonly test = signal<Test | null>(null);
  readonly attempts = signal<TestAttempt[]>([]);
  readonly loading = signal(true);
  readonly starting = signal(false);
  readonly now = signal(Date.now());

  readonly locked = computed(() => this.tests.pending().some((t) => t.id === this.id()));
  readonly passed = computed(() => this.attempts().some((a) => a.passed));
  readonly inProgress = computed(() => this.attempts().find((a) => a.status === 'in_progress') ?? null);
  readonly awaitingReview = computed(() => this.attempts().some((a) => a.status === 'submitted'));
  readonly notOpenYet = computed(() => { const s = this.test()?.starts_at; return !!s && new Date(s).getTime() > this.now(); });
  readonly cooldownLeft = computed(() => {
    const t = this.test();
    const last = this.attempts().map((a) => a.submitted_at).filter((x): x is string => !!x).sort().pop();
    if (!t || !last) return 0;
    return Math.max(0, (new Date(last).getTime() + t.retake_cooldown_min * 60_000 - this.now()) / 1000);
  });
  readonly cooldownText = computed(() => formatDuration(this.cooldownLeft()));

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private async load(id: string) {
    this.loading.set(true);
    try {
      const [test, attempts] = await Promise.all([this.tests.getTest(id), this.tests.myAttempts(id), this.tests.refreshPending()]);
      this.test.set(test);
      this.attempts.set(attempts);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load test' });
    } finally {
      this.loading.set(false);
    }
  }

  async start() {
    const t = this.test();
    if (!t || this.starting()) return;
    this.starting.set(true);
    try {
      const attempt = await this.tests.startAttempt(t.id);
      await this.router.navigate([APP_ROUTES.tests, t.id, 'attempt', attempt.id]);
    } catch (err) {
      if (err instanceof CooldownError) this.toast.info(err.message, { title: 'Take a short break' });
      else this.toast.error(errorMessage(err), { title: 'Could not start test' });
      await this.load(t.id);
    } finally {
      this.starting.set(false);
    }
  }

  statusLabel(a: TestAttempt) {
    if (a.status === 'in_progress') return 'In progress';
    if (a.status === 'submitted') return 'Waiting for review';
    return a.passed ? 'Passed' : 'Not passed';
  }
}
