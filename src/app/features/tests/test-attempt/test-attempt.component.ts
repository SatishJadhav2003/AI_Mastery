import { Component, computed, DestroyRef, effect, HostListener, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { AnswerValue, isAnswered, ReviewKey, Test, TestAnswer, TestAttempt, TestOption, TestQuestion } from '../../../core/models';
import { ConfirmService } from '../../../core/services/confirm.service';
import { TestService } from '../../../core/services/test.service';
import { ToastService } from '../../../core/services/toast.service';
import { appendSpoken } from '../../../core/services/voice.service';
import { errorMessage } from '../../../core/utils/error-message';
import { formatDuration, seededShuffle } from '../../../core/utils/time';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MarkdownViewerComponent } from '../../../shared/components/markdown-viewer/markdown-viewer.component';
import { ProgressBarComponent } from '../../../shared/components/progress-bar/progress-bar.component';
import { ProgressRingComponent } from '../../../shared/components/progress-ring/progress-ring.component';
import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { VoiceInputComponent } from '../../../shared/components/voice-input/voice-input.component';

const TRUE_FALSE: TestOption[] = [{ id: 'true', text: 'True' }, { id: 'false', text: 'False' }];

/** /tests/:id/attempt/:attemptId — the test player while in progress, the result once submitted. */
@Component({
  selector: 'app-test-attempt',
  standalone: true,
  imports: [RouterLink, IconComponent, MarkdownViewerComponent, ProgressBarComponent, ProgressRingComponent, SkeletonComponent, EmptyStateComponent, VoiceInputComponent],
  templateUrl: './test-attempt.component.html',
})
export class TestAttemptComponent {
  private tests = inject(TestService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private router = inject(Router);
  readonly routes = APP_ROUTES;

  readonly id = input.required<string>();
  readonly attemptId = input.required<string>();

  readonly test = signal<Test | null>(null);
  readonly attempt = signal<TestAttempt | null>(null);
  readonly questions = signal<TestQuestion[]>([]);
  readonly answers = signal<Map<string, AnswerValue>>(new Map());
  readonly results = signal<Map<string, TestAnswer>>(new Map());
  readonly review = signal<Map<string, ReviewKey>>(new Map());
  readonly loading = signal(true);
  readonly index = signal(0);
  readonly flagged = signal<Set<string>>(new Set());
  readonly showGrid = signal(false);
  readonly submitting = signal(false);
  readonly saveState = signal<'idle' | 'saving' | 'saved' | 'error'>('idle');
  readonly now = signal(Date.now());

  readonly inProgress = computed(() => this.attempt()?.status === 'in_progress');
  readonly current = computed(() => this.questions()[this.index()] ?? null);
  readonly answeredCount = computed(() => this.questions().filter((q) => isAnswered(this.answers().get(q.id))).length);
  readonly remaining = computed(() => {
    const d = this.attempt()?.deadline_at;
    return d ? Math.max(0, (new Date(d).getTime() - this.now()) / 1000) : null;
  });
  readonly remainingText = computed(() => { const r = this.remaining(); return r === null ? '' : formatDuration(r); });
  readonly lowTime = computed(() => { const r = this.remaining(); return r !== null && r < 60; });
  readonly hasReview = computed(() => this.review().size > 0);
  readonly cooldownLeft = computed(() => {
    const t = this.test(); const a = this.attempt();
    if (!t || !a?.submitted_at || a.passed || a.status !== 'graded') return 0;
    return Math.max(0, (new Date(a.submitted_at).getTime() + t.retake_cooldown_min * 60_000 - this.now()) / 1000);
  });
  readonly cooldownText = computed(() => formatDuration(this.cooldownLeft()));

  private dirty = new Set<string>();
  private saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private autoSubmitted = false;

  constructor() {
    effect(() => {
      const attemptId = this.attemptId();
      untracked(() => this.load(attemptId));
    });
    const tick = setInterval(() => {
      this.now.set(Date.now());
      if (this.inProgress() && this.remaining() === 0 && !this.autoSubmitted) {
        this.autoSubmitted = true;
        this.toast.warning('Time is up — submitting your answers.');
        this.doSubmit();
      }
    }, 1000);
    inject(DestroyRef).onDestroy(() => { clearInterval(tick); this.flushAll(); });
  }

  private async load(attemptId: string) {
    this.loading.set(true);
    try {
      const attempt = await this.tests.getAttempt(attemptId);
      if (!attempt) { this.attempt.set(null); return; }
      const [test, questions, answers] = await Promise.all([
        this.tests.getTest(attempt.test_id), this.tests.getQuestions(attempt.test_id), this.tests.getAnswers(attemptId),
      ]);
      this.test.set(test);
      this.attempt.set(attempt);
      this.questions.set(test?.shuffle ? seededShuffle(questions, attempt.id).map((q) => ({ ...q, options: seededShuffle(q.options, attempt.id + q.id) })) : questions);
      this.answers.set(new Map(answers.map((a) => [a.question_id, a.answer])));
      this.results.set(new Map(answers.map((a) => [a.question_id, a])));
      if (attempt.status !== 'in_progress') {
        const keys = await this.tests.getReview(attempt.id).catch(() => []);
        this.review.set(new Map(keys.map((k) => [k.question_id, k])));
      }
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load test' });
    } finally {
      this.loading.set(false);
    }
  }

  // ---------- Answering ----------
  optionsOf(q: TestQuestion): TestOption[] {
    return q.type === 'true_false' ? TRUE_FALSE : q.options;
  }

  isSelected(q: TestQuestion, optId: string): boolean {
    const a = this.answers().get(q.id);
    if (q.type === 'multi') return Array.isArray(a) && a.includes(optId);
    if (q.type === 'true_false') return a === (optId === 'true');
    return a === optId;
  }

  choose(q: TestQuestion, optId: string) {
    let value: AnswerValue;
    if (q.type === 'multi') {
      const cur = this.answers().get(q.id);
      const list = Array.isArray(cur) ? [...cur] : [];
      value = list.includes(optId) ? list.filter((x) => x !== optId) : [...list, optId];
    } else if (q.type === 'true_false') {
      value = optId === 'true';
    } else {
      value = optId;
    }
    this.setAnswer(q.id, value, 0);
  }

  writeShort(q: TestQuestion, text: string) {
    this.setAnswer(q.id, text, 900);
  }

  speakShort(q: TestQuestion, text: string) {
    const current = this.answers().get(q.id);
    this.setAnswer(q.id, appendSpoken(typeof current === 'string' ? current : '', text), 0);
  }

  private setAnswer(questionId: string, value: AnswerValue, delay: number) {
    this.answers.update((m) => new Map(m).set(questionId, value));
    this.dirty.add(questionId);
    const t = this.saveTimers.get(questionId);
    if (t) clearTimeout(t);
    this.saveTimers.set(questionId, setTimeout(() => this.flush(questionId), delay));
  }

  private async flush(questionId: string) {
    const a = this.attempt();
    if (!a || !this.dirty.has(questionId)) return;
    this.saveTimers.delete(questionId);
    this.dirty.delete(questionId);
    this.saveState.set('saving');
    try {
      await this.tests.saveAnswer(a.id, questionId, this.answers().get(questionId) ?? null);
      this.saveState.set('saved');
    } catch (err) {
      this.dirty.add(questionId); // retry on next flush / submit
      this.saveState.set('error');
      console.error('[Test] save failed', err);
    }
  }

  private async flushAll() {
    this.saveTimers.forEach((t) => clearTimeout(t));
    this.saveTimers.clear();
    await Promise.all([...this.dirty].map((id) => this.flush(id)));
  }

  isAnsweredQ(id: string): boolean {
    return isAnswered(this.answers().get(id));
  }

  toggleFlag(id: string) {
    this.flagged.update((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  go(i: number) {
    this.index.set(Math.max(0, Math.min(this.questions().length - 1, i)));
    this.showGrid.set(false);
    window.scrollTo({ top: 0 });
  }

  async submit() {
    const unanswered = this.questions().length - this.answeredCount();
    const ok = await this.confirm.ask({
      title: 'Submit test?',
      message: unanswered ? `You have ${unanswered} unanswered question${unanswered > 1 ? 's' : ''}. Unanswered questions get 0 points.` : 'You can\'t change your answers after submitting.',
      confirmText: 'Submit',
    });
    if (ok) await this.doSubmit();
  }

  private async doSubmit() {
    const a = this.attempt();
    if (!a || this.submitting()) return;
    this.submitting.set(true);
    try {
      await this.flushAll();
      const result = await this.tests.submit(a.id);
      await this.load(result.id);
      window.scrollTo({ top: 0 });
      if (result.passed) this.toast.success('You passed! 🎉', { title: 'Test complete' });
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not submit' });
    } finally {
      this.submitting.set(false);
    }
  }

  @HostListener('window:beforeunload')
  onUnload() {
    if (this.dirty.size) this.flushAll();
  }

  // ---------- Result helpers ----------
  answerLabel(q: TestQuestion, a: AnswerValue | undefined): string {
    if (!isAnswered(a)) return '— (not answered)';
    if (q.type === 'short') return String(a);
    if (q.type === 'true_false') return a ? 'True' : 'False';
    const ids = Array.isArray(a) ? a : [a as string];
    return ids.map((id) => q.options.find((o) => o.id === id)?.text ?? id).join(', ');
  }

  resultTone(q: TestQuestion): 'correct' | 'partial' | 'wrong' | 'pending' {
    const r = this.results().get(q.id);
    if (!r || r.points_awarded === null) return q.type === 'short' && isAnswered(r?.answer) ? 'pending' : 'wrong';
    if (r.points_awarded >= q.points) return 'correct';
    return r.points_awarded > 0 ? 'partial' : 'wrong';
  }

  async retake() {
    const t = this.test();
    if (t) await this.router.navigate([APP_ROUTES.tests, t.id]);
  }
}
