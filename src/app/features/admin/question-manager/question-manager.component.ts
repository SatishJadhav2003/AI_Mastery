import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { DIFFICULTIES, Difficulty, InterviewQuestion, QUESTION_TYPES, QuestionType } from '../../../core/models';
import { ConfirmService } from '../../../core/services/confirm.service';
import { InterviewService } from '../../../core/services/interview.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/error-message';
import { DifficultyBadgeComponent } from '../../../shared/components/difficulty-badge/difficulty-badge.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MarkdownEditorComponent } from '../../../shared/components/markdown-editor/markdown-editor.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';

/** Interview questions panel inside the topic editor. */
@Component({
  selector: 'app-question-manager',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, IconComponent, ModalComponent, MarkdownEditorComponent, DifficultyBadgeComponent],
  templateUrl: './question-manager.component.html',
})
export class QuestionManagerComponent {
  private interview = inject(InterviewService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private fb = inject(FormBuilder);
  readonly routes = APP_ROUTES;
  readonly difficulties = DIFFICULTIES;
  readonly types = QUESTION_TYPES;

  readonly topicId = input.required<string>();
  readonly questions = signal<InterviewQuestion[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly modal = signal<{ open: boolean; editId: string | null }>({ open: false, editId: null });

  readonly form = this.fb.nonNullable.group({
    question: ['', [Validators.required, Validators.maxLength(1000)]],
    answer: ['', [Validators.required]],
    difficulty: ['beginner' as Difficulty],
    type: ['concept' as QuestionType],
    tags: [''],
    note: ['', Validators.maxLength(200)],
    is_published: [true],
  });

  constructor() {
    effect(() => {
      const id = this.topicId();
      untracked(() => this.load(id));
    });
  }

  async load(topicId = this.topicId()) {
    try {
      this.questions.set(await this.interview.getQuestionsForTopic(topicId));
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load questions' });
    } finally {
      this.loading.set(false);
    }
  }

  open(q?: InterviewQuestion) {
    this.form.reset({
      question: q?.question ?? '', answer: q?.answer ?? '', difficulty: q?.difficulty ?? 'beginner', type: q?.type ?? 'concept',
      tags: q?.tags.join(', ') ?? '', note: q?.note ?? '', is_published: q?.is_published ?? true,
    });
    this.modal.set({ open: true, editId: q?.id ?? null });
  }

  close() {
    this.modal.set({ open: false, editId: null });
  }

  async save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const input = {
      question: v.question.trim(),
      answer: v.answer,
      difficulty: v.difficulty,
      type: v.type,
      tags: [...new Set(v.tags.split(',').map((t) => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 8),
      note: v.note.trim() || null,
      is_published: v.is_published,
    };
    const editId = this.modal().editId;
    this.busy.set(true);
    try {
      if (editId) await this.interview.updateQuestion(editId, input);
      else await this.interview.createQuestion(this.topicId(), input, this.questions().length + 1);
      this.toast.success(editId ? 'Question updated' : 'Question added');
      this.close();
      await this.load();
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save question' });
    } finally {
      this.busy.set(false);
    }
  }

  async togglePublish(q: InterviewQuestion) {
    try {
      await this.interview.updateQuestion(q.id, { is_published: !q.is_published });
      this.questions.update((list) => list.map((x) => (x.id === q.id ? { ...x, is_published: !q.is_published } : x)));
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not update' });
    }
  }

  async remove(q: InterviewQuestion) {
    const ok = await this.confirm.ask({
      title: 'Delete question?',
      message: 'The question and all learners\' answers, reviews and AI feedback for it will be permanently deleted.',
      confirmText: 'Delete', danger: true,
    });
    if (!ok) return;
    try {
      await this.interview.deleteQuestion(q.id);
      this.questions.update((list) => list.filter((x) => x.id !== q.id));
      this.toast.success('Question deleted');
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not delete' });
    }
  }

  async move(index: number, dir: -1 | 1) {
    const before = this.questions();
    const list = [...before];
    [list[index], list[index + dir]] = [list[index + dir], list[index]];
    this.questions.set(list);
    try {
      await this.interview.reorderQuestions(list.map((q) => q.id));
    } catch (err) {
      this.questions.set(before);
      this.toast.error(errorMessage(err), { title: 'Could not reorder' });
    }
  }
}
