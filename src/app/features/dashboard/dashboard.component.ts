import { DateBadgeComponent } from '../../shared/components/date-badge/date-badge.component';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../core/constants/routes.const';
import { AuthService } from '../../core/services/auth.service';
import { CatalogService } from '../../core/services/catalog.service';
import { InterviewService } from '../../core/services/interview.service';
import { TestService } from '../../core/services/test.service';
import { DailyService } from '../../core/services/daily.service';
import { questionStatus } from '../../core/models';
import { ProgressService } from '../../core/services/progress.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/utils/error-message';
import { progressStats } from '../../core/utils/progress-stats';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';
import { ProgressRingComponent } from '../../shared/components/progress-ring/progress-ring.component';
import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [DateBadgeComponent, RouterLink, IconComponent, ProgressBarComponent, ProgressRingComponent, SkeletonComponent, EmptyStateComponent],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private catalog = inject(CatalogService);
  private progress = inject(ProgressService);
  private toast = inject(ToastService);
  readonly interview = inject(InterviewService);
  readonly tests = inject(TestService);
  readonly daily = inject(DailyService);
  readonly awaitingReview = signal(0);
  readonly routes = APP_ROUTES;
  readonly loading = signal(true);

  readonly firstName = computed(() => this.auth.profile()?.full_name?.split(' ')[0] || 'there');
  readonly greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });

  private readonly isDone = (id: string) => this.progress.isCompleted(id);

  readonly overall = computed(() => { this.progress.progress(); return progressStats(this.catalog.orderedTopics(), this.isDone); });

  readonly moduleStats = computed(() => {
    this.progress.progress();
    return this.catalog.publicModules().map((m) => ({ id: m.id, title: m.title, ...progressStats(m.topics, this.isDone) }));
  });

  readonly minutesLeft = computed(() => {
    this.progress.progress();
    return this.catalog.orderedTopics().filter((t) => !this.isDone(t.id)).reduce((sum, t) => sum + t.est_minutes, 0);
  });

  /** Last opened topic if still unfinished, otherwise the first unfinished topic. */
  readonly continueTopic = computed(() => {
    this.progress.progress();
    const list = this.catalog.orderedTopics();
    const last = list.find((t) => t.id === this.progress.lastViewedTopicId());
    if (last && !this.isDone(last.id)) return { topic: last, resume: true };
    const next = list.find((t) => !this.isDone(t.id));
    return next ? { topic: next, resume: false } : null;
  });

  /** Interview stats over published questions of public topics. */
  readonly interviewStats = computed(() => {
    this.interview.state();
    const publicTopicIds = new Set(this.catalog.orderedTopics().map((t) => t.id));
    const qs = this.interview.questions().filter((q) => q.is_published && publicTopicIds.has(q.topic_id));
    const states = qs.map((q) => this.interview.stateOf(q.id));
    const attempted = states.filter((s) => ['attempted', 'awaiting_review', 'reviewed'].includes(questionStatus(s))).length;
    const nailed = states.filter((s) => s.answer?.self_rating === 'nailed').length;
    const scores = states.map((s) => s.ai?.score).filter((x): x is number => typeof x === 'number');
    return {
      total: qs.length,
      attemptedPct: qs.length ? Math.round((attempted / qs.length) * 100) : 0,
      nailedPct: qs.length ? Math.round((nailed / qs.length) * 100) : 0,
      avgAi: scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : null,
      revisit: qs.filter((q) => this.interview.stateOf(q.id).answer?.self_rating === 'needs_work').slice(0, 3),
    };
  });

  async ngOnInit() {
    try {
      await Promise.all([this.catalog.ensureLoaded(), this.progress.ensureLoaded(), this.tests.refreshPending()]);
      // Interview data is optional here — the dashboard still works if it fails.
      Promise.all([this.interview.ensureQuestionsLoaded(), this.interview.ensureStateLoaded()]).catch((e) => console.error('[Dashboard] interview data', e));
      if (!this.auth.isAdmin()) this.daily.ensureLoaded().catch(() => {});
      if (this.auth.isAdmin()) this.interview.countAwaitingReview().then((n) => this.awaitingReview.set(n)).catch(() => {});
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load your progress' });
    } finally {
      this.loading.set(false);
    }
  }
}
