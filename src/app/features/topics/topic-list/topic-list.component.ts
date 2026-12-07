import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { CatalogService } from '../../../core/services/catalog.service';
import { ProgressService } from '../../../core/services/progress.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/error-message';
import { progressStats } from '../../../core/utils/progress-stats';
import { DifficultyBadgeComponent } from '../../../shared/components/difficulty-badge/difficulty-badge.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { ProgressBarComponent } from '../../../shared/components/progress-bar/progress-bar.component';
import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';

@Component({
  selector: 'app-topic-list',
  standalone: true,
  imports: [RouterLink, IconComponent, ProgressBarComponent, DifficultyBadgeComponent, EmptyStateComponent, SkeletonComponent],
  templateUrl: './topic-list.component.html',
})
export class TopicListComponent implements OnInit {
  readonly catalog = inject(CatalogService);
  readonly progress = inject(ProgressService);
  private toast = inject(ToastService);
  readonly routes = APP_ROUTES;
  readonly loading = signal(true);

  readonly modules = computed(() => {
    this.progress.progress(); // recompute when progress changes
    return this.catalog.publicModules().map((m) => ({
      ...m,
      stats: progressStats(m.topics, (id) => this.progress.isCompleted(id)),
    }));
  });

  async ngOnInit() {
    try {
      await Promise.all([this.catalog.ensureLoaded(), this.progress.ensureLoaded()]);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load topics' });
    } finally {
      this.loading.set(false);
    }
  }
}
