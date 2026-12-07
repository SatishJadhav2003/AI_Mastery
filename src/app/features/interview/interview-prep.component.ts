import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../core/constants/routes.const';
import { DIFFICULTIES, InterviewQuestion, QUESTION_TYPES, QuestionStatus, questionStatus, STATUS_LABELS } from '../../core/models';
import { CatalogService } from '../../core/services/catalog.service';
import { InterviewService } from '../../core/services/interview.service';
import { ToastService } from '../../core/services/toast.service';
import { errorMessage } from '../../core/utils/error-message';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';
import { QuestionCardComponent } from '../../shared/components/question-card/question-card.component';
import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';

type StatusFilter = '' | QuestionStatus | 'needs_work' | 'nailed' | 'bookmarked';
const PRACTICE_SIZE = 10;

/** /interview — question bank across all topics + practice mode. */
@Component({
  selector: 'app-interview-prep',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, QuestionCardComponent, EmptyStateComponent, SkeletonComponent, ProgressBarComponent],
  templateUrl: './interview-prep.component.html',
})
export class InterviewPrepComponent implements OnInit {
  private catalog = inject(CatalogService);
  readonly interview = inject(InterviewService);
  private toast = inject(ToastService);
  readonly routes = APP_ROUTES;
  readonly difficulties = DIFFICULTIES;
  readonly types = QUESTION_TYPES;
  readonly statusOptions: { value: StatusFilter; label: string }[] = [
    { value: '', label: 'Any status' },
    ...(Object.entries(STATUS_LABELS) as [QuestionStatus, string][]).map(([value, label]) => ({ value, label })),
    { value: 'needs_work', label: '😕 Rated: needs work' },
    { value: 'nailed', label: '💪 Rated: nailed it' },
    { value: 'bookmarked', label: '⭐ Bookmarked' },
  ];

  readonly loading = signal(true);
  readonly showFilters = signal(false);

  // Filters
  readonly search = signal('');
  readonly moduleId = signal('');
  readonly topicId = signal('');
  readonly difficulty = signal('');
  readonly type = signal('');
  readonly status = signal<StatusFilter>('');

  // Practice mode
  readonly practice = signal<InterviewQuestion[] | null>(null);
  readonly practiceIndex = signal(0);
  readonly practiceDone = signal(false);

  /** Topic id → { topic, module } for public topics only. */
  private readonly topicMap = computed(() => {
    const map = new Map<string, { title: string; slug: string; moduleId: string; moduleTitle: string }>();
    for (const m of this.catalog.publicModules()) for (const t of m.topics) map.set(t.id, { title: t.title, slug: t.slug, moduleId: m.id, moduleTitle: m.title });
    return map;
  });

  readonly modules = computed(() => this.catalog.publicModules());
  readonly topicsForFilter = computed(() => {
    const mid = this.moduleId();
    return this.modules().filter((m) => !mid || m.id === mid).flatMap((m) => m.topics);
  });

  /** Published questions of public topics, in curriculum order. */
  readonly allQuestions = computed(() => {
    const order = new Map(this.catalog.orderedTopics().map((t, i) => [t.id, i]));
    return this.interview.questions()
      .filter((q) => q.is_published && this.topicMap().has(q.topic_id))
      .sort((a, b) => (order.get(a.topic_id)! - order.get(b.topic_id)!) || a.sort_order - b.sort_order);
  });

  readonly filtered = computed(() => {
    this.interview.state();
    const term = this.search().trim().toLowerCase();
    return this.allQuestions().filter((q) => {
      const t = this.topicMap().get(q.topic_id)!;
      if (this.moduleId() && t.moduleId !== this.moduleId()) return false;
      if (this.topicId() && q.topic_id !== this.topicId()) return false;
      if (this.difficulty() && q.difficulty !== this.difficulty()) return false;
      if (this.type() && q.type !== this.type()) return false;
      const st = this.interview.stateOf(q.id);
      switch (this.status()) {
        case '': break;
        case 'needs_work': case 'nailed': if (st.answer?.self_rating !== this.status()) return false; break;
        case 'bookmarked': if (!st.bookmarked) return false; break;
        default: if (questionStatus(st) !== this.status()) return false;
      }
      if (term && !`${q.question} ${q.tags.join(' ')} ${t.title}`.toLowerCase().includes(term)) return false;
      return true;
    });
  });

  readonly activeFilterCount = computed(() => [this.moduleId(), this.topicId(), this.difficulty(), this.type(), this.status()].filter(Boolean).length);

  readonly stats = computed(() => {
    this.interview.state();
    const all = this.allQuestions();
    const states = all.map((q) => this.interview.stateOf(q.id));
    const attempted = states.filter((s) => ['attempted', 'awaiting_review', 'reviewed'].includes(questionStatus(s))).length;
    const nailed = states.filter((s) => s.answer?.self_rating === 'nailed').length;
    const awaiting = states.filter((s) => questionStatus(s) === 'awaiting_review').length;
    const scores = states.map((s) => s.ai?.score).filter((x): x is number => typeof x === 'number');
    return {
      total: all.length,
      attempted,
      attemptedPct: all.length ? Math.round((attempted / all.length) * 100) : 0,
      nailedPct: all.length ? Math.round((nailed / all.length) * 100) : 0,
      awaiting,
      avgAi: scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '–',
    };
  });

  readonly practiceSummary = computed(() => {
    this.interview.state();
    const list = this.practice() ?? [];
    const st = list.map((q) => this.interview.stateOf(q.id));
    return {
      total: list.length,
      nailed: st.filter((s) => s.answer?.self_rating === 'nailed').length,
      okay: st.filter((s) => s.answer?.self_rating === 'okay').length,
      needsWork: st.filter((s) => s.answer?.self_rating === 'needs_work').length,
      submitted: st.filter((s) => !!s.answer?.submitted_for_review_at).length,
    };
  });

  async ngOnInit() {
    try {
      await Promise.all([this.catalog.ensureLoaded(), this.interview.ensureQuestionsLoaded(), this.interview.ensureStateLoaded()]);
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load questions' });
    } finally {
      this.loading.set(false);
    }
  }

  contextOf(q: InterviewQuestion) {
    const t = this.topicMap().get(q.topic_id);
    return t ? `${t.moduleTitle} · ${t.title}` : null;
  }

  onModuleChange(id: string) {
    this.moduleId.set(id);
    if (this.topicId() && !this.topicsForFilter().some((t) => t.id === this.topicId())) this.topicId.set('');
  }

  clearFilters() {
    this.search.set(''); this.moduleId.set(''); this.topicId.set(''); this.difficulty.set(''); this.type.set(''); this.status.set('');
  }

  startPractice() {
    const pool = [...this.filtered()];
    if (!pool.length) { this.toast.info('No questions match your filters.'); return; }
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    this.practice.set(pool.slice(0, PRACTICE_SIZE));
    this.practiceIndex.set(0);
    this.practiceDone.set(false);
    window.scrollTo({ top: 0 });
  }

  next() {
    const list = this.practice();
    if (!list) return;
    if (this.practiceIndex() < list.length - 1) this.practiceIndex.update((i) => i + 1);
    else this.practiceDone.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  prev() {
    this.practiceIndex.update((i) => Math.max(0, i - 1));
  }

  exitPractice() {
    this.practice.set(null);
    this.practiceDone.set(false);
  }
}
