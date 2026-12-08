import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TEST_QUESTION_TYPES, TestOption, TestQuestionType, TestQuestionWithKey } from '../../../../core/models';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { MarkdownEditorComponent } from '../../../../shared/components/markdown-editor/markdown-editor.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

export interface TestQuestionDraft {
  id?: string;
  type: TestQuestionType;
  question: string;
  options: TestOption[];
  points: number;
  partial_credit: boolean;
  correct: string | string[] | boolean | null;
  explanation: string | null;
}

const newOption = (text = ''): TestOption => ({ id: crypto.randomUUID().slice(0, 8), text });

/** Modal to create / edit one test question and its answer key. */
@Component({
  selector: 'app-test-question-form',
  standalone: true,
  imports: [FormsModule, ModalComponent, MarkdownEditorComponent, IconComponent],
  templateUrl: './test-question-form.component.html',
})
export class TestQuestionFormComponent {
  readonly open = input(false);
  readonly question = input<TestQuestionWithKey | null>(null);
  readonly busy = input(false);
  readonly save = output<TestQuestionDraft>();
  readonly closed = output<void>();

  readonly types = TEST_QUESTION_TYPES;
  readonly type = signal<TestQuestionType>('single');
  readonly text = signal('');
  readonly options = signal<TestOption[]>([]);
  readonly correctIds = signal<string[]>([]);
  readonly trueFalse = signal<boolean>(true);
  readonly modelAnswer = signal('');
  readonly points = signal(1);
  readonly partial = signal(false);
  readonly explanation = signal('');
  readonly submitted = signal(false);
  readonly typeHint = computed(() => this.types.find((x) => x.value === this.type())?.hint ?? '');

  readonly error = computed(() => {
    if (!this.text().trim()) return 'Write the question.';
    if (this.points() <= 0) return 'Points must be more than 0.';
    const t = this.type();
    if (t === 'single' || t === 'multi') {
      const filled = this.options().filter((o) => o.text.trim());
      if (filled.length < 2) return 'Add at least 2 options.';
      const correct = this.correctIds().filter((id) => filled.some((o) => o.id === id));
      if (!correct.length) return 'Mark the correct option' + (t === 'multi' ? 's.' : '.');
    }
    return null;
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const q = this.question();
      untracked(() => this.reset(q));
    });
  }

  private reset(q: TestQuestionWithKey | null) {
    this.submitted.set(false);
    this.type.set(q?.type ?? 'single');
    this.text.set(q?.question ?? '');
    this.points.set(q?.points ?? 1);
    this.partial.set(q?.partial_credit ?? false);
    this.explanation.set(q?.key?.explanation ?? '');
    this.options.set(q?.options?.length ? q.options.map((o) => ({ ...o })) : [newOption(), newOption(), newOption(), newOption()]);
    const c = q?.key?.correct;
    this.correctIds.set(Array.isArray(c) ? c : typeof c === 'string' && q?.type !== 'short' ? [c] : []);
    this.trueFalse.set(typeof c === 'boolean' ? c : true);
    this.modelAnswer.set(q?.type === 'short' && typeof c === 'string' ? c : '');
  }

  setType(t: TestQuestionType) {
    this.type.set(t);
    if (t === 'single' && this.correctIds().length > 1) this.correctIds.set(this.correctIds().slice(0, 1));
  }

  setOptionText(id: string, text: string) {
    this.options.update((list) => list.map((o) => (o.id === id ? { ...o, text } : o)));
  }

  addOption() {
    if (this.options().length < 8) this.options.update((l) => [...l, newOption()]);
  }

  removeOption(id: string) {
    this.options.update((l) => l.filter((o) => o.id !== id));
    this.correctIds.update((l) => l.filter((x) => x !== id));
  }

  toggleCorrect(id: string) {
    if (this.type() === 'single') this.correctIds.set([id]);
    else this.correctIds.update((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  }

  submit() {
    this.submitted.set(true);
    if (this.error()) return;
    const t = this.type();
    const options = t === 'single' || t === 'multi' ? this.options().filter((o) => o.text.trim()).map((o) => ({ id: o.id, text: o.text.trim() })) : [];
    const ids = this.correctIds().filter((id) => options.some((o) => o.id === id));
    this.save.emit({
      id: this.question()?.id,
      type: t,
      question: this.text().trim(),
      options,
      points: Number(this.points()),
      partial_credit: t === 'multi' && this.partial(),
      correct: t === 'single' ? ids[0] : t === 'multi' ? ids : t === 'true_false' ? this.trueFalse() : this.modelAnswer().trim() || null,
      explanation: this.explanation().trim() || null,
    });
  }
}
