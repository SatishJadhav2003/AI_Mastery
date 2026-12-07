import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../core/constants/routes.const';
import { AuthService } from '../../core/services/auth.service';
import { CatalogService } from '../../core/services/catalog.service';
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
  imports: [RouterLink, IconComponent, ProgressBarComponent, ProgressRingComponent, SkeletonComponent, EmptyStateComponent],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent implements OnInit {
  readonly auth = inject(AuthService);
  private catalog = inject(CatalogService);
  private progress = inject(ProgressService);
  private toast = inject(ToastService);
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

  async ngOnInit() {
    try {
      await Promise.all([this.catalog.ensureLoaded(), this.progress.ensureLoaded()]);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load your progress' });
    } finally {
      this.loading.set(false);
    }
  }
}
