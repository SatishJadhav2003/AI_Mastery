import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { REVIEW_RATINGS, ReviewQueueItem, ReviewRating, SELF_RATINGS } from '../../../core/models';
import { InterviewService } from '../../../core/services/interview.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/error-message';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MarkdownEditorComponent } from '../../../shared/components/markdown-editor/markdown-editor.component';
import { MarkdownViewerComponent } from '../../../shared/components/markdown-viewer/markdown-viewer.component';
import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { AdminTabsComponent } from '../admin-tabs/admin-tabs.component';

type Tab = 'awaiting' | 'reviewed' | 'all';

/** /admin/reviews — learners' submitted answers; ?question=<id> shows every answer to one question. */
@Component({
  selector: 'app-review-queue',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, AdminTabsComponent, IconComponent, MarkdownViewerComponent, MarkdownEditorComponent, EmptyStateComponent, SkeletonComponent],
  templateUrl: './review-queue.component.html',
})
export class ReviewQueueComponent implements OnInit {
  private interview = inject(InterviewService);
  private toast = inject(ToastService);
  readonly routes = APP_ROUTES;
  readonly ratings = REVIEW_RATINGS;

  /** Optional ?question= query param (component input binding). */
  readonly question = input<string | undefined>(undefined);

  readonly items = signal<ReviewQueueItem[]>([]);
  readonly loading = signal(true);
  readonly tab = signal<Tab>('awaiting');
  readonly openKey = signal<string | null>(null);
  readonly saving = signal(false);
  readonly feedback = signal('');
  readonly rating = signal<ReviewRating>('okay');

  readonly awaitingCount = computed(() => this.items().filter((i) => this.isAwaiting(i)).length);
  readonly visible = computed(() => {
    const t = this.tab();
    if (this.question()) return this.items();
    return this.items().filter((i) => t === 'all' || (t === 'awaiting' ? this.isAwaiting(i) : !this.isAwaiting(i)));
  });

  async ngOnInit() {
    await this.load();
  }

  async load() {
    this.loading.set(true);
    try {
      this.items.set(await this.interview.getSubmittedAnswers(this.question()));
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load answers' });
    } finally {
      this.loading.set(false);
    }
  }

  key(i: ReviewQueueItem) { return `${i.user_id}:${i.question_id}`; }

  isAwaiting(i: ReviewQueueItem) {
    return !!i.submitted_for_review_at && (!i.review || i.review.reviewed_at < i.submitted_for_review_at);
  }

  learner(i: ReviewQueueItem) { return i.profile?.full_name || i.profile?.email || 'Learner'; }
  selfRating(i: ReviewQueueItem) { const r = SELF_RATINGS.find((x) => x.value === i.self_rating); return r ? `${r.emoji} ${r.label}` : null; }
  ratingLabel(v: string) { return this.ratings.find((r) => r.value === v)?.label ?? v; }

  toggle(i: ReviewQueueItem) {
    const k = this.key(i);
    if (this.openKey() === k) { this.openKey.set(null); return; }
    this.openKey.set(k);
    this.feedback.set(i.review?.feedback ?? '');
    this.rating.set(i.review?.rating ?? 'okay');
  }

  async saveReview(i: ReviewQueueItem) {
    if (!this.feedback().trim()) { this.toast.warning('Write some feedback first.'); return; }
    this.saving.set(true);
    try {
      const review = await this.interview.saveReview(i.user_id, i.question_id, this.feedback().trim(), this.rating());
      this.items.update((list) => list.map((x) => (this.key(x) === this.key(i) ? { ...x, review } : x)));
      this.openKey.set(null);
      this.toast.success(`Review sent to ${this.learner(i)}`);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save review' });
    } finally {
      this.saving.set(false);
    }
  }
}
