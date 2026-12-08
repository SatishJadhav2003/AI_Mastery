import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/routes.const';
import { AnswerValue, isAnswered, LearnerProfile, Test, TestAnswer, TestAttempt, TestQuestionWithKey } from '../../../../core/models';
import { TestService } from '../../../../core/services/test.service';
import { ToastService } from '../../../../core/services/toast.service';
import { errorMessage } from '../../../../core/utils/error-message';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { MarkdownViewerComponent } from '../../../../shared/components/markdown-viewer/markdown-viewer.component';
import { ProgressBarComponent } from '../../../../shared/components/progress-bar/progress-bar.component';
import { SkeletonComponent } from '../../../../shared/components/skeleton/skeleton.component';
import { AdminTabsComponent } from '../../admin-tabs/admin-tabs.component';

type Row = {
  learner: LearnerProfile;
  attempts: TestAttempt[];
  best: number | null;
  status: 'passed' | 'unlocked' | 'awaiting' | 'in_progress' | 'failed' | 'not_started';
};

const STATUS: Record<Row['status'], { label: string; tone: string }> = {
  passed: { label: 'Passed', tone: 'text-emerald-600 dark:text-emerald-400' },
  unlocked: { label: 'Unlocked by you', tone: 'text-primary-600 dark:text-primary-300' },
  awaiting: { label: 'Needs grading', tone: 'text-amber-600 dark:text-amber-400' },
  in_progress: { label: 'In progress', tone: 'text-secondary-700 dark:text-secondary-400' },
  failed: { label: 'Not passed', tone: 'text-rose-600 dark:text-rose-400' },
  not_started: { label: 'Not started', tone: 'text-slate-500 dark:text-slate-400' },
};

/** /admin/tests/:id/results */
@Component({
  selector: 'app-test-results',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, AdminTabsComponent, IconComponent, MarkdownViewerComponent, ProgressBarComponent, SkeletonComponent, EmptyStateComponent],
  templateUrl: './test-results.component.html',
})
export class TestResultsComponent {
  private tests = inject(TestService);
  private toast = inject(ToastService);
  readonly routes = APP_ROUTES;
  readonly statusMeta = STATUS;

  readonly id = input.required<string>();
  readonly test = signal<Test | null>(null);
  readonly questions = signal<TestQuestionWithKey[]>([]);
  readonly learners = signal<LearnerProfile[]>([]);
  readonly assignees = signal<Set<string>>(new Set());
  readonly overrides = signal<Set<string>>(new Set());
  readonly attempts = signal<TestAttempt[]>([]);
  readonly answers = signal<TestAnswer[]>([]);
  readonly loading = signal(true);
  readonly openLearner = signal<string | null>(null);
  readonly openAttempt = signal<string | null>(null);
  readonly grades = signal<Record<string, { points: number; feedback: string }>>({});
  readonly busy = signal(false);

  readonly rows = computed<Row[]>(() => {
    const t = this.test();
    if (!t) return [];
    const assigned = this.learners().filter((l) =>
      this.assignees().has(l.id) || (t.audience === 'all' && (!t.published_at || l.created_at <= t.published_at)));
    return assigned.map((learner) => {
      const list = this.attempts().filter((a) => a.user_id === learner.id);
      const graded = list.filter((a) => a.status === 'graded' && a.percent !== null).map((a) => Number(a.percent));
      let status: Row['status'] = 'not_started';
      if (list.some((a) => a.passed)) status = 'passed';
      else if (this.overrides().has(learner.id)) status = 'unlocked';
      else if (list.some((a) => a.status === 'submitted')) status = 'awaiting';
      else if (list.some((a) => a.status === 'in_progress')) status = 'in_progress';
      else if (list.length) status = 'failed';
      return { learner, attempts: list, best: graded.length ? Math.max(...graded) : null, status };
    }).sort((a, b) => ['awaiting', 'failed', 'in_progress', 'not_started', 'unlocked', 'passed'].indexOf(a.status) -
                       ['awaiting', 'failed', 'in_progress', 'not_started', 'unlocked', 'passed'].indexOf(b.status));
  });

  readonly summary = computed(() => {
    const r = this.rows();
    return {
      total: r.length,
      passed: r.filter((x) => x.status === 'passed').length,
      awaiting: r.filter((x) => x.status === 'awaiting').length,
      notStarted: r.filter((x) => x.status === 'not_started').length,
    };
  });

  /** Average score per question across submitted attempts. */
  readonly questionStats = computed(() => {
    const submitted = new Set(this.attempts().filter((a) => a.status !== 'in_progress').map((a) => a.id));
    return this.questions().map((q) => {
      const list = this.answers().filter((a) => a.question_id === q.id && submitted.has(a.attempt_id) && a.points_awarded !== null);
      const avg = list.length ? list.reduce((s, a) => s + Number(a.points_awarded) / Number(q.points), 0) / list.length : null;
      return { q, count: list.length, pct: avg === null ? null : Math.round(avg * 100) };
    });
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  async load(id = this.id()) {
    try {
      const [test, questions, learners, assignees, overrides, attempts] = await Promise.all([
        this.tests.getTest(id), this.tests.getQuestionsWithKeys(id), this.tests.listLearners(),
        this.tests.getAssignees(id), this.tests.getOverrides(id), this.tests.getAllAttempts(id),
      ]);
      this.test.set(test);
      this.questions.set(questions);
      this.learners.set(learners);
      this.assignees.set(new Set(assignees));
      this.overrides.set(new Set(overrides));
      this.attempts.set(attempts);
      this.answers.set(await this.tests.getAnswersForAttempts(attempts.map((a) => a.id)));
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load results' });
    } finally {
      this.loading.set(false);
    }
  }

  toggleLearner(id: string) {
    this.openLearner.set(this.openLearner() === id ? null : id);
    this.openAttempt.set(null);
  }

  toggleAttempt(a: TestAttempt) {
    if (this.openAttempt() === a.id) { this.openAttempt.set(null); return; }
    this.openAttempt.set(a.id);
    const g: Record<string, { points: number; feedback: string }> = {};
    for (const q of this.questions().filter((x) => x.type === 'short')) {
      const ans = this.answerOf(a.id, q.id);
      g[q.id] = { points: Number(ans?.points_awarded ?? ans?.ai_score ?? 0), feedback: ans?.feedback ?? '' };
    }
    this.grades.set(g);
  }

  answerOf(attemptId: string, questionId: string) {
    return this.answers().find((x) => x.attempt_id === attemptId && x.question_id === questionId);
  }

  label(q: TestQuestionWithKey, v: AnswerValue | undefined): string {
    if (!isAnswered(v)) return '— not answered';
    if (q.type === 'short') return String(v);
    if (q.type === 'true_false') return v ? 'True' : 'False';
    const ids = Array.isArray(v) ? v : [v as string];
    return ids.map((id) => q.options.find((o) => o.id === id)?.text ?? id).join(', ');
  }

  setGrade(qid: string, field: 'points' | 'feedback', value: string) {
    this.grades.update((g) => ({ ...g, [qid]: { ...g[qid], [field]: field === 'points' ? Number(value) : value } }));
  }

  async saveGrade(attemptId: string, q: TestQuestionWithKey) {
    const g = this.grades()[q.id];
    this.busy.set(true);
    try {
      await this.tests.gradeAnswer(attemptId, q.id, g.points, g.feedback.trim() || null);
      await this.load();
      this.toast.success('Grade saved', { duration: 2000 });
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save grade' });
    } finally {
      this.busy.set(false);
    }
  }

  async aiSuggest(attemptId: string) {
    this.busy.set(true);
    try {
      await this.tests.requestAiGrading(attemptId);
      await this.load();
      const a = this.attempts().find((x) => x.id === attemptId);
      if (a) { this.openAttempt.set(null); this.toggleAttempt(a); }
      this.toast.success('AI suggestions ready');
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'AI grading failed' });
    } finally {
      this.busy.set(false);
    }
  }

  async toggleOverride(userId: string) {
    const on = !this.overrides().has(userId);
    try {
      await this.tests.setOverride(this.id(), userId, on);
      this.overrides.update((s) => { const n = new Set(s); on ? n.add(userId) : n.delete(userId); return n; });
      this.toast.success(on ? 'Content unlocked for this learner' : 'Unlock removed');
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not update' });
    }
  }

  hasUngraded(attemptId: string) {
    return this.questions().some((q) => q.type === 'short' && this.answerOf(attemptId, q.id)?.points_awarded === null);
  }
}
