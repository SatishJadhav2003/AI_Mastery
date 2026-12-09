import { Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { Difficulty, InterviewQuestion, QuestionStatus, questionStatus, SELF_RATINGS, SelfRating, REVIEW_RATINGS, STATUS_LABELS } from '../../../core/models';
import { InterviewService } from '../../../core/services/interview.service';
import { ToastService } from '../../../core/services/toast.service';
import { appendSpoken } from '../../../core/services/voice.service';
import { errorMessage } from '../../../core/utils/error-message';
import { IconComponent } from '../icon/icon.component';
import { MarkdownViewerComponent } from '../markdown-viewer/markdown-viewer.component';
import { VoiceInputComponent } from '../voice-input/voice-input.component';

const MIN_SUBMIT_CHARS = 20;

/**
 * One interview question for a learner: write (optional) → reveal → self-rate,
 * submit for admin review (AI feedback runs automatically), see review + AI feedback.
 */
@Component({
  selector: 'app-question-card',
  standalone: true,
  imports: [IconComponent, MarkdownViewerComponent, VoiceInputComponent],
  templateUrl: './question-card.component.html',
})
export class QuestionCardComponent {
  private interview = inject(InterviewService);
  private toast = inject(ToastService);

  readonly question = input.required<InterviewQuestion>();
  readonly index = input<number | null>(null);
  /** Extra context line, e.g. topic title in the question bank. */
  readonly context = input<string | null>(null);
  readonly startExpanded = input(false);
  /** Practice mode: no collapse, larger layout. */
  readonly focusMode = input(false);

  readonly ratings = SELF_RATINGS;
  readonly reviewRatings = REVIEW_RATINGS;
  readonly minChars = MIN_SUBMIT_CHARS;
  readonly statusLabel = STATUS_LABELS;
  readonly difficultyDot: Record<Difficulty, string> = { beginner: 'bg-emerald-500', intermediate: 'bg-amber-500', advanced: 'bg-rose-500' };
  readonly statusTone: Record<QuestionStatus, string> = {
    not_started: '', viewed: 'text-slate-600 dark:text-slate-300', attempted: 'text-primary-600 dark:text-primary-300',
    awaiting_review: 'text-amber-600 dark:text-amber-400', reviewed: 'text-emerald-600 dark:text-emerald-400',
  };

  readonly expanded = signal(false);
  readonly draft = signal('');
  readonly saveState = signal<'idle' | 'saving' | 'saved'>('idle');
  readonly submitting = signal(false);
  readonly aiLoading = signal(false);
  readonly aiError = signal<string | null>(null);
  readonly showReference = signal(false);

  readonly tagLine = computed(() => this.question().tags.map((t) => `#${t}`).join('  '));
  readonly qs = computed(() => this.interview.stateOf(this.question().id));
  readonly status = computed(() => questionStatus(this.qs()));
  readonly hasDraft = computed(() => this.draft().trim().length > 0);
  readonly canSubmit = computed(() => this.draft().trim().length >= MIN_SUBMIT_CHARS && !this.submitting());
  readonly aiOutdated = computed(() => { const ai = this.qs().ai; return !!ai && ai.answer_snapshot.trim() !== this.draft().trim(); });
  readonly newReview = computed(() => { const r = this.qs().review; return !!r && !r.seen_at; });
  readonly reviewRatingLabel = computed(() => this.reviewRatings.find((r) => r.value === this.qs().review?.rating)?.label ?? '');
  readonly scoreTone = computed(() => {
    const s = this.qs().ai?.score ?? 0;
    return s >= 8 ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' : s >= 5 ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10' : 'text-rose-600 dark:text-rose-400 bg-rose-500/10';
  });

  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSaved = '';

  constructor() {
    // Load the saved answer into the editor once (and when the question changes).
    effect(() => {
      const id = this.question().id;
      untracked(() => {
        const saved = this.interview.stateOf(id).answer;
        this.draft.set(saved?.answer_text ?? '');
        this.lastSaved = saved?.answer_text ?? '';
        this.showReference.set(!!saved?.revealed_at);
        this.expanded.set(this.startExpanded() || this.focusMode());
        this.aiError.set(null);
      });
    });

    // Mark a new admin review as seen once the learner opens the card.
    effect(() => {
      if (this.expanded() && this.newReview()) {
        const id = this.question().id;
        untracked(() => setTimeout(() => this.interview.markReviewsSeen([id]), 2000));
      }
    });

    inject(DestroyRef).onDestroy(() => this.flushSave());
  }

  toggle() {
    if (!this.focusMode()) this.expanded.update((v) => !v);
  }

  /** Spoken answer → appended to the draft and saved. */
  onSpoken(text: string) {
    this.onDraft(appendSpoken(this.draft(), text));
    this.flushSave();
  }

  onDraft(value: string) {
    this.draft.set(value);
    this.saveState.set('idle');
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), 1000);
  }

  /** Autosave the learner's draft. */
  async flushSave() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    const text = this.draft();
    if (text === this.lastSaved) return;
    this.saveState.set('saving');
    try {
      await this.interview.saveAnswer(this.question().id, { answer_text: text });
      this.lastSaved = text;
      this.saveState.set('saved');
    } catch (err) {
      this.saveState.set('idle');
      this.toast.error(errorMessage(err), { title: 'Could not save your answer' });
    }
  }

  async reveal() {
    this.showReference.set(true);
    try {
      await this.flushSave();
      await this.interview.reveal(this.question().id);
    } catch (err) {
      console.error('[Question] reveal failed', err);
    }
  }

  async rate(rating: SelfRating) {
    const next = this.qs().answer?.self_rating === rating ? null : rating;
    try {
      await this.interview.saveAnswer(this.question().id, { self_rating: next });
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save rating' });
    }
  }

  async toggleBookmark() {
    try {
      await this.interview.setBookmark(this.question().id, !this.qs().bookmarked);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not update bookmark' });
    }
  }

  /** Submit for admin review; AI feedback runs automatically right after. */
  async submit() {
    if (!this.canSubmit()) return;
    this.submitting.set(true);
    try {
      if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
      await this.interview.submitForReview(this.question().id, this.draft());
      this.lastSaved = this.draft();
      this.toast.success('Sent for review. Getting AI feedback…', { title: 'Submitted' });
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not submit' });
      this.submitting.set(false);
      return;
    }
    this.submitting.set(false);
    await this.getAiFeedback();
  }

  async getAiFeedback() {
    this.aiLoading.set(true);
    this.aiError.set(null);
    try {
      await this.flushSave();
      await this.interview.requestAiFeedback(this.question().id);
    } catch (err) {
      this.aiError.set(err instanceof Error ? err.message : 'AI feedback failed.');
    } finally {
      this.aiLoading.set(false);
    }
  }
}
