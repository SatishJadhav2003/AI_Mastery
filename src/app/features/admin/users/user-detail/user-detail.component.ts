import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/routes.const';
import { AdminUsersData, ModuleProgressForUser } from '../../../../core/models';
import { AdminUsersService } from '../../../../core/services/admin-users.service';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { ToastService } from '../../../../core/services/toast.service';
import { errorMessage } from '../../../../core/utils/error-message';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { ProgressBarComponent } from '../../../../shared/components/progress-bar/progress-bar.component';
import { ProgressRingComponent } from '../../../../shared/components/progress-ring/progress-ring.component';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { AdminTabsComponent } from '../../admin-tabs/admin-tabs.component';

/** /admin/users/:id — one learner: progress, tests, interview activity and module access. */
@Component({
  selector: 'app-user-detail',
  standalone: true,
  imports: [DatePipe, RouterLink, AdminTabsComponent, IconComponent, ProgressBarComponent, ProgressRingComponent, EmptyStateComponent, SkeletonComponent],
  templateUrl: './user-detail.component.html',
})
export class UserDetailComponent {
  private users = inject(AdminUsersService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  readonly routes = APP_ROUTES;

  readonly id = input.required<string>();
  readonly data = signal<AdminUsersData | null>(null);
  readonly loading = signal(true);
  readonly busy = signal<string | null>(null);

  readonly learner = computed(() => this.data()?.learners.find((l) => l.id === this.id()) ?? null);
  readonly summary = computed(() => { const d = this.data(); const l = this.learner(); return d && l ? this.users.summary(d, l) : null; });
  readonly modules = computed<ModuleProgressForUser[]>(() => { const d = this.data(); return d ? this.users.moduleProgress(d, this.id()) : []; });
  readonly published = computed(() => this.modules().filter((m) => m.module.is_published));
  readonly drafts = computed(() => this.modules().filter((m) => !m.module.is_published));
  readonly lockedPublished = computed(() => this.published().filter((m) => !m.access));
  readonly tests = computed(() => { const d = this.data(); return d ? this.users.testsFor(d, this.id()) : []; });

  constructor() {
    effect(() => {
      this.id();
      untracked(() => this.load());
    });
  }

  async load() {
    try {
      this.data.set(await this.users.load());
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load learner' });
    } finally {
      this.loading.set(false);
    }
  }

  async grant(m: ModuleProgressForUser) {
    this.busy.set(m.module.id);
    try {
      await this.users.grant(this.id(), [m.module.id]);
      await this.load();
      this.toast.success(`"${m.module.title}" unlocked`, { duration: 2000 });
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not unlock' });
    } finally {
      this.busy.set(null);
    }
  }

  async revoke(m: ModuleProgressForUser) {
    const ok = await this.confirm.ask({
      title: 'Remove access?',
      message: `${this.learner()?.full_name || 'This learner'} won't see "${m.module.title}" any more. Their progress is kept and comes back if you unlock it again.`,
      confirmText: 'Remove access', danger: true,
    });
    if (!ok) return;
    this.busy.set(m.module.id);
    try {
      await this.users.revoke(this.id(), m.module.id);
      await this.load();
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not remove access' });
    } finally {
      this.busy.set(null);
    }
  }

  async grantAll() {
    const ids = this.lockedPublished().map((m) => m.module.id);
    if (!ids.length) return;
    this.busy.set('all');
    try {
      await this.users.grant(this.id(), ids);
      await this.load();
      this.toast.success(`${ids.length} module(s) unlocked`);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not unlock' });
    } finally {
      this.busy.set(null);
    }
  }
}
