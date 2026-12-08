import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/routes.const';
import { LearnerProfile, ShowAnswers, Test, TEST_QUESTION_TYPES, TestQuestionWithKey } from '../../../../core/models';
import { ConfirmService } from '../../../../core/services/confirm.service';
import { TestService } from '../../../../core/services/test.service';
import { ToastService } from '../../../../core/services/toast.service';
import { errorMessage } from '../../../../core/utils/error-message';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { MarkdownEditorComponent } from '../../../../shared/components/markdown-editor/markdown-editor.component';
import { MarkdownViewerComponent } from '../../../../shared/components/markdown-viewer/markdown-viewer.component';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { AdminTabsComponent } from '../../admin-tabs/admin-tabs.component';
import { TestQuestionDraft, TestQuestionFormComponent } from '../test-question-form/test-question-form.component';

/** ISO → value for <input type="datetime-local"> (local time). */
const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

/** /admin/tests/:id — settings, who takes it, questions, publish. */
@Component({
  selector: 'app-test-builder',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, RouterLink, AdminTabsComponent, IconComponent, MarkdownEditorComponent, MarkdownViewerComponent,
            SkeletonComponent, EmptyStateComponent, TestQuestionFormComponent],
  templateUrl: './test-builder.component.html',
})
export class TestBuilderComponent {
  private tests = inject(TestService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private fb = inject(FormBuilder);
  readonly routes = APP_ROUTES;
  readonly typeLabel = Object.fromEntries(TEST_QUESTION_TYPES.map((t) => [t.value, t.label]));

  readonly id = input.required<string>();
  readonly test = signal<Test | null>(null);
  readonly questions = signal<TestQuestionWithKey[]>([]);
  readonly learners = signal<LearnerProfile[]>([]);
  readonly assignees = signal<Set<string>>(new Set());
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly qModal = signal<{ open: boolean; question: TestQuestionWithKey | null }>({ open: false, question: null });
  readonly qSaving = signal(false);
  readonly search = signal('');
  readonly assignDirty = signal(false);

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(120)]],
    description: [''],
    time_limit_min: [20 as number | null],
    pass_percent: [60, [Validators.required, Validators.min(1), Validators.max(100)]],
    unlock_rule: ['pass' as 'pass' | 'attempt'],
    retake_cooldown_min: [10, [Validators.min(0), Validators.max(1440)]],
    shuffle: [true],
    show_answers: ['after_pass' as ShowAnswers],
    is_required: [true],
    audience: ['all' as 'all' | 'selected'],
    starts_at: [''],
    due_at: [''],
  });

  readonly totalPoints = computed(() => this.questions().reduce((s, q) => s + Number(q.points), 0));
  readonly audience = signal<'all' | 'selected'>('all');
  readonly filteredLearners = computed(() => {
    const term = this.search().trim().toLowerCase();
    return this.learners().filter((l) => !term || `${l.full_name ?? ''} ${l.email}`.toLowerCase().includes(term));
  });
  /** For "All learners" tests: people who joined after publishing (not included automatically). */
  readonly lateJoiners = computed(() => {
    const p = this.test()?.published_at;
    return p ? this.learners().filter((l) => l.created_at > p) : [];
  });
  readonly allCount = computed(() => {
    const p = this.test()?.published_at;
    return p ? this.learners().filter((l) => l.created_at <= p).length : this.learners().length;
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
    this.form.controls.audience.valueChanges.subscribe((v) => { this.audience.set(v); });
  }

  private async load(id: string) {
    this.loading.set(true);
    try {
      const [test, questions, learners, assignees] = await Promise.all([
        this.tests.getTest(id), this.tests.getQuestionsWithKeys(id), this.tests.listLearners(), this.tests.getAssignees(id),
      ]);
      this.test.set(test);
      this.questions.set(questions);
      this.learners.set(learners);
      this.assignees.set(new Set(assignees));
      this.assignDirty.set(false);
      if (test) this.resetForm(test);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load test' });
    } finally {
      this.loading.set(false);
    }
  }

  private resetForm(t: Test) {
    this.form.reset({
      title: t.title, description: t.description ?? '', time_limit_min: t.time_limit_min, pass_percent: t.pass_percent,
      unlock_rule: t.unlock_rule, retake_cooldown_min: t.retake_cooldown_min, shuffle: t.shuffle, show_answers: t.show_answers,
      is_required: t.is_required, audience: t.audience, starts_at: toLocalInput(t.starts_at), due_at: toLocalInput(t.due_at),
    });
    this.audience.set(t.audience);
  }

  // ---------- Settings ----------
  async saveSettings(): Promise<boolean> {
    const t = this.test();
    if (!t) return false;
    if (this.form.invalid) { this.form.markAllAsTouched(); this.toast.warning('Check the highlighted settings.'); return false; }
    const v = this.form.getRawValue();
    this.saving.set(true);
    try {
      const updated = await this.tests.updateTest(t.id, {
        title: v.title.trim(), description: v.description.trim() || null,
        time_limit_min: v.time_limit_min ? Number(v.time_limit_min) : null,
        pass_percent: Number(v.pass_percent), unlock_rule: v.unlock_rule, retake_cooldown_min: Number(v.retake_cooldown_min ?? 0),
        shuffle: v.shuffle, show_answers: v.show_answers, is_required: v.is_required, audience: v.audience,
        starts_at: fromLocalInput(v.starts_at), due_at: fromLocalInput(v.due_at),
      });
      if (this.assignDirty()) {
        await this.tests.setAssignees(t.id, [...this.assignees()]);
        this.assignDirty.set(false);
      }
      this.test.set(updated);
      this.resetForm(updated);
      this.toast.success('Test saved', { duration: 2000 });
      return true;
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save' });
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  toggleAssignee(id: string) {
    this.assignees.update((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    this.assignDirty.set(true);
  }

  // ---------- Status ----------
  async setStatus(status: 'published' | 'closed' | 'draft') {
    const t = this.test();
    if (!t) return;
    if (status === 'published') {
      if (!this.questions().length) { this.toast.warning('Add at least one question before publishing.'); return; }
      if (this.form.value.audience === 'selected' && !this.assignees().size) { this.toast.warning('Pick at least one learner, or choose "All learners".'); return; }
      const who = this.form.value.audience === 'all' ? `all ${this.allCount()} current learners` : `${this.assignees().size} selected learner(s)`;
      const ok = await this.confirm.ask({
        title: 'Publish test?',
        message: this.form.value.is_required
          ? `This is a required test. Learning content will be locked for ${who} until they pass.`
          : `The test will be available to ${who}.`,
        confirmText: 'Publish',
      });
      if (!ok) return;
    }
    if (!(await this.saveSettings())) return;
    try {
      this.test.set(await this.tests.updateTest(t.id, { status }));
      this.toast.success(status === 'published' ? 'Test published' : status === 'closed' ? 'Test closed — content unlocked for everyone' : 'Test moved back to draft');
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not update status' });
    }
  }

  // ---------- Questions ----------
  openQuestion(q: TestQuestionWithKey | null = null) {
    this.qModal.set({ open: true, question: q });
  }

  async saveQuestion(d: TestQuestionDraft) {
    const t = this.test();
    if (!t) return;
    this.qSaving.set(true);
    try {
      await this.tests.saveQuestion(t.id,
        { id: d.id, type: d.type, question: d.question, options: d.options, points: d.points, partial_credit: d.partial_credit },
        { correct: d.correct, explanation: d.explanation },
        this.questions().length + 1);
      this.questions.set(await this.tests.getQuestionsWithKeys(t.id));
      this.qModal.set({ open: false, question: null });
      this.toast.success(d.id ? 'Question updated' : 'Question added', { duration: 2000 });
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save question' });
    } finally {
      this.qSaving.set(false);
    }
  }

  async removeQuestion(q: TestQuestionWithKey) {
    const ok = await this.confirm.ask({ title: 'Delete question?', message: 'Learners\' answers to this question will be deleted too.', confirmText: 'Delete', danger: true });
    if (!ok) return;
    try {
      await this.tests.deleteQuestion(q.id);
      this.questions.update((l) => l.filter((x) => x.id !== q.id));
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not delete' });
    }
  }

  async moveQuestion(i: number, dir: -1 | 1) {
    const before = this.questions();
    const list = [...before];
    [list[i], list[i + dir]] = [list[i + dir], list[i]];
    this.questions.set(list);
    try {
      await this.tests.reorderQuestions(list.map((q) => q.id));
    } catch (err) {
      this.questions.set(before);
      this.toast.error(errorMessage(err), { title: 'Could not reorder' });
    }
  }

  correctLabel(q: TestQuestionWithKey): string {
    const c = q.key?.correct;
    if (q.type === 'true_false') return c === true ? 'True' : c === false ? 'False' : '—';
    if (q.type === 'short') return 'Model answer set';
    const ids = Array.isArray(c) ? c : c ? [c as string] : [];
    return ids.map((id) => q.options.find((o) => o.id === id)?.text ?? '?').join(', ') || '—';
  }
}
