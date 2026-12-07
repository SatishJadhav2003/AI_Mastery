import { Component, computed, effect, HostListener, inject, input, signal, untracked, viewChildren } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { BlockInput, BlockType, DIFFICULTIES, Difficulty, Module, TopicBlock, TopicWithBlocks } from '../../../core/models';
import { CatalogService } from '../../../core/services/catalog.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ContentService } from '../../../core/services/content.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/error-message';
import { SLUG_PATTERN } from '../../../core/utils/slugify';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { BLOCK_META, BlockEditorComponent } from '../block-editor/block-editor.component';
import { QuestionManagerComponent } from '../question-manager/question-manager.component';

const NEW_PREFIX = 'new-';

/** /admin/topics/:id — edit topic details and its content blocks. */
@Component({
  selector: 'app-topic-editor',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, IconComponent, SkeletonComponent, EmptyStateComponent, BlockEditorComponent, QuestionManagerComponent],
  templateUrl: './topic-editor.component.html',
})
export class TopicEditorComponent {
  private content = inject(ContentService);
  private catalog = inject(CatalogService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private fb = inject(FormBuilder);
  readonly routes = APP_ROUTES;
  readonly difficulties = DIFFICULTIES;
  readonly blockTypes = Object.entries(BLOCK_META) as [BlockType, (typeof BLOCK_META)[BlockType]][];

  /** Bound from the :id route param. */
  readonly id = input.required<string>();

  readonly topic = signal<TopicWithBlocks | null>(null);
  readonly modules = signal<Module[]>([]);
  readonly blocks = signal<TopicBlock[]>([]);
  readonly loading = signal(true);
  readonly savingMeta = signal(false);
  readonly savingBlockId = signal<string | null>(null);

  private readonly editors = viewChildren(BlockEditorComponent);

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(120)]],
    slug: ['', [Validators.required, Validators.pattern(SLUG_PATTERN)]],
    description: ['', [Validators.maxLength(300)]],
    module_id: ['', Validators.required],
    difficulty: ['beginner' as Difficulty, Validators.required],
    est_minutes: [10, [Validators.required, Validators.min(1), Validators.max(600)]],
    is_published: [false],
  });

  readonly savedBlockCount = computed(() => this.blocks().filter((b) => !b.id.startsWith(NEW_PREFIX)).length);

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  private async load(id: string) {
    this.loading.set(true);
    try {
      const [topic, modules] = await Promise.all([this.content.getTopicById(id), this.content.getModulesWithTopics()]);
      this.modules.set(modules);
      this.topic.set(topic);
      if (topic) {
        this.blocks.set(topic.blocks);
        this.resetForm(topic);
      }
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load topic' });
    } finally {
      this.loading.set(false);
    }
  }

  private resetForm(t: TopicWithBlocks) {
    this.form.reset({
      title: t.title, slug: t.slug, description: t.description ?? '', module_id: t.module_id,
      difficulty: t.difficulty, est_minutes: t.est_minutes, is_published: t.is_published,
    });
  }

  // ---------- Topic details ----------
  async saveMeta() {
    const t = this.topic();
    if (!t) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.savingMeta.set(true);
    try {
      if (v.slug !== t.slug && (await this.content.isSlugTaken(v.slug, t.id))) {
        this.form.controls.slug.setErrors({ taken: true });
        this.form.controls.slug.markAsTouched();
        return;
      }
      if (v.is_published && !t.is_published && this.savedBlockCount() === 0) {
        const ok = await this.confirm.ask({ title: 'Publish an empty topic?', message: 'This topic has no saved content yet. Learners will see an empty page.', confirmText: 'Publish anyway' });
        if (!ok) return;
      }
      const patch = { ...v, title: v.title.trim(), description: v.description.trim() || null, est_minutes: Number(v.est_minutes) };
      await this.content.updateTopic(t.id, patch);
      const updated = { ...t, ...patch, blocks: this.blocks() };
      this.topic.set(updated);
      this.resetForm(updated);
      this.catalog.invalidate();
      this.toast.success('Topic details saved');
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save' });
    } finally {
      this.savingMeta.set(false);
    }
  }

  isModulePublished(id: string) {
    return this.modules().find((m) => m.id === id)?.is_published ?? false;
  }

  // ---------- Blocks ----------
  addBlock(type: BlockType) {
    const t = this.topic();
    if (!t) return;
    const local: TopicBlock = { id: `${NEW_PREFIX}${crypto.randomUUID()}`, topic_id: t.id, type, title: null, content: '', sort_order: 0 };
    this.blocks.update((list) => [...list, local]);
    setTimeout(() => document.getElementById(`block-${local.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  async saveBlock(index: number, input: BlockInput) {
    const block = this.blocks()[index];
    if (!block) return;
    this.savingBlockId.set(block.id);
    try {
      let saved: TopicBlock;
      if (block.id.startsWith(NEW_PREFIX)) {
        saved = await this.content.createBlock(block.topic_id, input, index + 1);
        this.replaceBlock(block.id, saved);
        await this.persistOrder(); // keep sort_order consistent with what's on screen
      } else {
        await this.content.updateBlock(block.id, input);
        saved = { ...block, ...input };
        this.replaceBlock(block.id, saved);
      }
      this.toast.success(`${BLOCK_META[block.type].label} block saved`, { duration: 2000 });
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save block' });
    } finally {
      this.savingBlockId.set(null);
    }
  }

  async removeBlock(index: number) {
    const block = this.blocks()[index];
    if (!block) return;
    if (block.id.startsWith(NEW_PREFIX)) {
      this.blocks.update((list) => list.filter((b) => b.id !== block.id));
      return;
    }
    const ok = await this.confirm.ask({ title: 'Delete block?', message: `This ${BLOCK_META[block.type].label.toLowerCase()} block will be permanently deleted.`, confirmText: 'Delete', danger: true });
    if (!ok) return;
    try {
      await this.content.deleteBlock(block.id);
      this.blocks.update((list) => list.filter((b) => b.id !== block.id));
      this.toast.success('Block deleted', { duration: 2000 });
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not delete block' });
    }
  }

  async moveBlock(index: number, dir: -1 | 1) {
    const before = this.blocks();
    const list = [...before];
    [list[index], list[index + dir]] = [list[index + dir], list[index]];
    this.blocks.set(list);
    try {
      await this.persistOrder();
    } catch (err) {
      this.blocks.set(before);
      this.toast.error(errorMessage(err), { title: 'Could not reorder' });
    }
  }

  private persistOrder() {
    const ids = this.blocks().map((b) => b.id).filter((id) => !id.startsWith(NEW_PREFIX));
    return this.content.reorder('topic_blocks', ids);
  }

  private replaceBlock(oldId: string, block: TopicBlock) {
    this.blocks.update((list) => list.map((b) => (b.id === oldId ? block : b)));
  }

  // ---------- Unsaved-changes protection ----------
  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.editors().some((e) => e.dirty()) || this.blocks().some((b) => b.id.startsWith(NEW_PREFIX));
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(e: BeforeUnloadEvent) {
    if (this.hasUnsavedChanges()) e.preventDefault();
  }

  canLeave(): Promise<boolean> | boolean {
    if (!this.hasUnsavedChanges()) return true;
    return this.confirm.ask({ title: 'Leave without saving?', message: 'You have unsaved changes on this topic. They will be lost.', confirmText: 'Leave', danger: true });
  }
}
