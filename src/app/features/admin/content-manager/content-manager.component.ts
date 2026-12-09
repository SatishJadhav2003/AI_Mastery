import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { ModuleWithTopics, Topic } from '../../../core/models';
import { CatalogService } from '../../../core/services/catalog.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ContentService } from '../../../core/services/content.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/error-message';
import { slugify, SLUG_PATTERN } from '../../../core/utils/slugify';
import { DifficultyBadgeComponent } from '../../../shared/components/difficulty-badge/difficulty-badge.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { AdminTabsComponent } from '../admin-tabs/admin-tabs.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';

/** /admin — manage modules and the topics inside them. */
@Component({
  selector: 'app-content-manager',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AdminTabsComponent, IconComponent, ModalComponent, EmptyStateComponent, SkeletonComponent, DifficultyBadgeComponent],
  templateUrl: './content-manager.component.html',
})
export class ContentManagerComponent implements OnInit {
  private content = inject(ContentService);
  private catalog = inject(CatalogService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  readonly routes = APP_ROUTES;

  readonly modules = signal<ModuleWithTopics[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);

  // Module modal
  readonly moduleModal = signal<{ open: boolean; editId: string | null }>({ open: false, editId: null });
  readonly moduleForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(80)]],
    description: ['', [Validators.maxLength(240)]],
  });

  // New topic modal
  readonly topicModal = signal<{ open: boolean; moduleId: string | null }>({ open: false, moduleId: null });
  private slugTouched = false;
  readonly topicForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(120)]],
    slug: ['', [Validators.required, Validators.pattern(SLUG_PATTERN)]],
  });

  constructor() {
    this.topicForm.controls.title.valueChanges.subscribe((title) => {
      if (!this.slugTouched) this.topicForm.controls.slug.setValue(slugify(title), { emitEvent: false });
    });
  }

  async ngOnInit() {
    await this.reload();
  }

  async reload() {
    try {
      this.modules.set(await this.content.getModulesWithTopics());
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load content' });
    } finally {
      this.loading.set(false);
    }
  }

  /** Run a mutation, then refresh admin + learner caches. */
  private async mutate(action: () => Promise<unknown>, success?: string): Promise<boolean> {
    this.busy.set(true);
    try {
      await action();
      if (success) this.toast.success(success);
      this.catalog.invalidate();
      await this.reload();
      return true;
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Action failed' });
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  topicCount(m: ModuleWithTopics, published: boolean) {
    return m.topics.filter((t) => t.is_published === published).length;
  }

  // ---------- Modules ----------
  openModuleModal(m?: ModuleWithTopics) {
    this.moduleForm.reset({ title: m?.title ?? '', description: m?.description ?? '' });
    this.moduleModal.set({ open: true, editId: m?.id ?? null });
  }

  async saveModule() {
    if (this.moduleForm.invalid) { this.moduleForm.markAllAsTouched(); return; }
    const { title, description } = this.moduleForm.getRawValue();
    const editId = this.moduleModal().editId;
    const payload = { title: title.trim(), description: description.trim() || null };
    const ok = await this.mutate(
      () => editId
        ? this.content.updateModule(editId, payload)
        : this.content.createModule({ ...payload, is_published: false }, this.modules().length + 1),
      editId ? 'Module updated' : 'Module created (draft)',
    );
    if (ok) this.moduleModal.set({ open: false, editId: null });
  }

  toggleModulePublish(m: ModuleWithTopics) {
    return this.mutate(() => this.content.updateModule(m.id, { is_published: !m.is_published }),
      m.is_published ? `"${m.title}" unpublished` : `"${m.title}" published — unlock it for learners in Admin → Users`);
  }

  async deleteModule(m: ModuleWithTopics) {
    const ok = await this.confirm.ask({
      title: 'Delete module?',
      message: `"${m.title}" and its ${m.topics.length} topic(s), including all their content and learners' progress, will be permanently deleted.`,
      confirmText: 'Delete', danger: true,
    });
    if (ok) await this.mutate(() => this.content.deleteModule(m.id), 'Module deleted');
  }

  moveModule(index: number, dir: -1 | 1) {
    const ids = this.modules().map((m) => m.id);
    [ids[index], ids[index + dir]] = [ids[index + dir], ids[index]];
    return this.mutate(() => this.content.reorder('modules', ids));
  }

  // ---------- Topics ----------
  openTopicModal(moduleId: string) {
    this.slugTouched = false;
    this.topicForm.reset({ title: '', slug: '' });
    this.topicModal.set({ open: true, moduleId });
  }

  onSlugInput() {
    this.slugTouched = true;
  }

  async createTopic() {
    if (this.topicForm.invalid) { this.topicForm.markAllAsTouched(); return; }
    const moduleId = this.topicModal().moduleId!;
    const { title, slug } = this.topicForm.getRawValue();
    this.busy.set(true);
    try {
      if (await this.content.isSlugTaken(slug)) {
        this.topicForm.controls.slug.setErrors({ taken: true });
        this.topicForm.controls.slug.markAsTouched();
        return;
      }
      const module = this.modules().find((m) => m.id === moduleId);
      const topic = await this.content.createTopic(
        { module_id: moduleId, title: title.trim(), slug, description: null, difficulty: 'beginner', est_minutes: 10, is_published: false },
        (module?.topics.length ?? 0) + 1,
      );
      this.catalog.invalidate();
      this.topicModal.set({ open: false, moduleId: null });
      this.toast.success('Topic created — now add some content.');
      await this.router.navigate([APP_ROUTES.adminTopic, topic.id]);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not create topic' });
    } finally {
      this.busy.set(false);
    }
  }

  toggleTopicPublish(t: Topic) {
    return this.mutate(() => this.content.updateTopic(t.id, { is_published: !t.is_published }),
      t.is_published ? 'Topic unpublished' : 'Topic published');
  }

  async deleteTopic(t: Topic) {
    const ok = await this.confirm.ask({
      title: 'Delete topic?',
      message: `"${t.title}", its content and learners' progress on it will be permanently deleted.`,
      confirmText: 'Delete', danger: true,
    });
    if (ok) await this.mutate(() => this.content.deleteTopic(t.id), 'Topic deleted');
  }

  moveTopic(m: ModuleWithTopics, index: number, dir: -1 | 1) {
    const ids = m.topics.map((t) => t.id);
    [ids[index], ids[index + dir]] = [ids[index + dir], ids[index]];
    return this.mutate(() => this.content.reorder('topics', ids));
  }
}
