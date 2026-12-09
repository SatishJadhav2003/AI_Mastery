import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/routes.const';
import {
  DAILY_ITEM_TYPES, DailyCompletion, DailyItem, DailyItemType, DailyPlanWithItems, InterviewQuestion, LearnerProfile, ModuleWithTopics, Test,
} from '../../../../core/models';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { ContentService } from '../../../../core/services/content.service';
import { DailyService } from '../../../../core/services/daily.service';
import { InterviewService } from '../../../../core/services/interview.service';
import { TestService } from '../../../../core/services/test.service';
import { ToastService } from '../../../../core/services/toast.service';
import { dayViews, istDate } from '../../../../core/utils/daily';
import { errorMessage } from '../../../../core/utils/error-message';
import { parseYouTubeId } from '../../../../core/utils/youtube';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { MarkdownEditorComponent } from '../../../../shared/components/markdown-editor/markdown-editor.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { ProgressBarComponent } from '../../../../shared/components/progress-bar/progress-bar.component';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { AdminTabsComponent } from '../../admin-tabs/admin-tabs.component';

interface ItemDraft {
  id?: string;
  type: DailyItemType;
  ref_id: string;
  title: string;
  instructions: string;
  content: string;
  video: string;
  requires_response: boolean;
}

const emptyDraft = (type: DailyItemType = 'topic'): ItemDraft =>
  ({ type, ref_id: '', title: '', instructions: '', content: '', video: '', requires_response: false });

/** /admin/daily/:id — build one day's task and see who completed it. */
@Component({
  selector: 'app-daily-builder',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, AdminTabsComponent, IconComponent, ModalComponent, MarkdownEditorComponent,
            ProgressBarComponent, EmptyStateComponent, SkeletonComponent],
  templateUrl: './daily-builder.component.html',
})
export class DailyBuilderComponent {
  private daily = inject(DailyService);
  private content = inject(ContentService);
  private interview = inject(InterviewService);
  private testService = inject(TestService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);
  readonly routes = APP_ROUTES;
  readonly itemTypes = DAILY_ITEM_TYPES;
  readonly typeMeta = Object.fromEntries(DAILY_ITEM_TYPES.map((t) => [t.value, t]));
  readonly today = istDate();

  readonly id = input.required<string>();
  readonly plan = signal<DailyPlanWithItems | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);

  // Settings form (signals keep it simple)
  readonly day = signal('');
  readonly title = signal('');
  readonly intro = signal('');
  readonly audience = signal<'all' | 'selected'>('all');
  readonly assignees = signal<Set<string>>(new Set());
  readonly dirty = signal(false);

  // Pick lists
  readonly modules = signal<ModuleWithTopics[]>([]);
  readonly questions = signal<InterviewQuestion[]>([]);
  readonly tests = signal<Test[]>([]);
  readonly learners = signal<LearnerProfile[]>([]);
  readonly completions = signal<DailyCompletion[]>([]);
  readonly allAssignees = signal<{ plan_id: string; user_id: string }[]>([]);
  readonly search = signal('');

  // Item modal
  readonly modal = signal(false);
  readonly draft = signal<ItemDraft>(emptyDraft());
  readonly itemSaving = signal(false);

  readonly topicOptions = computed(() => this.modules().flatMap((m) => m.topics.filter((t) => t.is_published).map((t) => ({ ...t, moduleTitle: m.title }))));
  readonly topicTitle = computed(() => new Map(this.topicOptions().map((t) => [t.id, t.title])));
  readonly questionOptions = computed(() => this.questions().filter((q) => q.is_published));
  readonly testOptions = computed(() => this.tests().filter((t) => t.status === 'published'));
  readonly filteredLearners = computed(() => {
    const t = this.search().trim().toLowerCase();
    return this.learners().filter((l) => !t || `${l.full_name ?? ''} ${l.email}`.toLowerCase().includes(t));
  });

  /** Results: one row per assigned learner. */
  readonly results = computed(() => {
    const p = this.plan();
    if (!p) return [];
    const assigned = this.daily.assignedLearners(p, this.learners(), this.allAssignees());
    return assigned.map((learner) => {
      const comps = this.completions().filter((c) => c.user_id === learner.id);
      const view = dayViews([p], comps, this.today)[0];
      return { learner, view, comps };
    });
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  private async load(id: string) {
    this.loading.set(true);
    try {
      const [plan, modules, , tests, learners, assignees, allAssignees] = await Promise.all([
        this.daily.getPlan(id), this.content.getModulesWithTopics(), this.interview.ensureQuestionsLoaded(),
        this.testService.listTests(), this.testService.listLearners(), this.daily.getAssignees(id), this.daily.allAssignees(),
      ]);
      this.plan.set(plan);
      this.modules.set(modules);
      this.questions.set(this.interview.questions());
      this.tests.set(tests);
      this.learners.set(learners);
      this.assignees.set(new Set(assignees));
      this.allAssignees.set(allAssignees);
      if (plan) {
        this.resetForm(plan);
        this.completions.set(await this.daily.allCompletions(plan.items.map((i) => i.id)));
      }
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load daily task' });
    } finally {
      this.loading.set(false);
    }
  }

  private resetForm(p: DailyPlanWithItems) {
    this.day.set(p.day); this.title.set(p.title); this.intro.set(p.intro ?? ''); this.audience.set(p.audience);
    this.dirty.set(false);
  }

  touch<T>(setter: (v: T) => void, v: T) { setter(v); this.dirty.set(true); }

  toggleAssignee(id: string) {
    this.assignees.update((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    this.dirty.set(true);
  }

  async save(status?: 'draft' | 'published'): Promise<boolean> {
    const p = this.plan();
    if (!p) return false;
    if (!this.title().trim() || !this.day()) { this.toast.warning('Day and title are required.'); return false; }
    this.saving.set(true);
    try {
      const updated = await this.daily.updatePlan(p.id, {
        day: this.day(), title: this.title().trim(), intro: this.intro().trim() || null, audience: this.audience(),
        ...(status ? { status } : {}),
      });
      await this.daily.setAssignees(p.id, [...this.assignees()]);
      this.plan.set({ ...p, ...updated });
      this.allAssignees.set(await this.daily.allAssignees());
      this.dirty.set(false);
      this.toast.success(status === 'published' ? 'Published — learners will see it on that day' : status === 'draft' ? 'Moved back to draft' : 'Saved', { duration: 2500 });
      return true;
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save' });
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  async publish() {
    const p = this.plan();
    if (!p) return;
    if (!p.items.length) { this.toast.warning('Add at least one item first.'); return; }
    if (this.audience() === 'selected' && !this.assignees().size) { this.toast.warning('Pick at least one learner, or choose All learners.'); return; }
    await this.save('published');
  }

  async remove() {
    const p = this.plan();
    if (!p) return;
    const ok = await this.confirm.ask({ title: 'Delete daily task?', message: `"${p.title}" and its completion records will be permanently deleted.`, confirmText: 'Delete', danger: true });
    if (!ok) return;
    try {
      await this.daily.deletePlan(p.id);
      await this.router.navigateByUrl(APP_ROUTES.adminDaily);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not delete' });
    }
  }

  // ---------- Items ----------
  openItem(item?: DailyItem) {
    this.draft.set(item ? {
      id: item.id, type: item.type, ref_id: item.ref_id ?? '', title: item.title, instructions: item.instructions ?? '',
      content: item.content ?? '', video: item.video_id ? `https://youtu.be/${item.video_id}` : '', requires_response: item.requires_response,
    } : emptyDraft());
    this.modal.set(true);
  }

  patchDraft(patch: Partial<ItemDraft>) {
    this.draft.update((d) => ({ ...d, ...patch }));
  }

  pickRef(id: string) {
    const d = this.draft();
    const title = d.type === 'topic' ? this.topicTitle().get(id)
      : d.type === 'question' ? this.questions().find((q) => q.id === id)?.question
      : this.tests().find((t) => t.id === id)?.title;
    this.patchDraft({ ref_id: id, title: d.title && d.ref_id ? d.title : (title ?? '').slice(0, 160) });
  }

  questionLabel(q: InterviewQuestion) {
    return `${this.topicTitle().get(q.topic_id) ?? ''} — ${q.question}`.slice(0, 140);
  }

  readonly draftVideoId = computed(() => { const v = this.draft().video.trim(); return v ? parseYouTubeId(v) : null; });
  readonly draftError = computed(() => {
    const d = this.draft();
    if (d.type !== 'custom' && !d.ref_id) return 'Pick what to assign.';
    if (!d.title.trim()) return 'Give it a title.';
    if (d.type === 'custom' && !d.content.trim() && !this.draftVideoId()) return 'Add some content or a video.';
    if (d.type === 'custom' && d.video.trim() && !this.draftVideoId()) return 'That doesn\'t look like a YouTube link.';
    return null;
  });

  async saveItem() {
    const p = this.plan();
    const d = this.draft();
    if (!p || this.draftError()) return;
    this.itemSaving.set(true);
    try {
      await this.daily.saveItem(p.id, {
        id: d.id, type: d.type, ref_id: d.type === 'custom' ? null : d.ref_id, title: d.title.trim(),
        instructions: d.instructions.trim() || null,
        content: d.type === 'custom' ? d.content.trim() || null : null,
        video_id: d.type === 'custom' ? this.draftVideoId() : null,
        requires_response: d.type === 'custom' && d.requires_response,
      }, p.items.length + 1);
      this.modal.set(false);
      const fresh = await this.daily.getPlan(p.id);
      if (fresh) this.plan.set(fresh);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save item' });
    } finally {
      this.itemSaving.set(false);
    }
  }

  async removeItem(item: DailyItem) {
    const ok = await this.confirm.ask({ title: 'Remove item?', message: `"${item.title}" will be removed from this day's task.`, confirmText: 'Remove', danger: true });
    if (!ok) return;
    try {
      await this.daily.deleteItem(item.id);
      this.plan.update((p) => (p ? { ...p, items: p.items.filter((i) => i.id !== item.id) } : p));
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not remove' });
    }
  }

  async moveItem(i: number, dir: -1 | 1) {
    const p = this.plan();
    if (!p) return;
    const items = [...p.items];
    [items[i], items[i + dir]] = [items[i + dir], items[i]];
    this.plan.set({ ...p, items });
    try {
      await this.daily.reorderItems(items.map((x) => x.id));
    } catch (err) {
      this.plan.set(p);
      this.toast.error(errorMessage(err), { title: 'Could not reorder' });
    }
  }

  statusLabel(s: string) {
    return { done: 'Done', late: 'Done late', in_progress: 'In progress', missed: 'Missed', today: 'Not started' }[s] ?? s;
  }
  statusTone(s: string) {
    return {
      done: 'text-emerald-600 dark:text-emerald-400', late: 'text-secondary-700 dark:text-secondary-400', in_progress: 'text-primary-600 dark:text-primary-300',
      missed: 'text-rose-600 dark:text-rose-400', today: 'text-amber-600 dark:text-amber-400',
    }[s] ?? '';
  }
  responseOf(itemId: string, userId: string) {
    return this.completions().find((c) => c.item_id === itemId && c.user_id === userId)?.response ?? null;
  }
}
