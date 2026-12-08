import { computed, effect, inject, Injectable, signal } from '@angular/core';
import {
  AnswerValue, LearnerProfile, MyTestSummary, ReviewKey, Test, TestAnswer, TestAttempt, TestInput, TestQuestion,
  TestQuestionKey, TestQuestionWithKey,
} from '../models';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

/** Thrown by startAttempt when the 10-minute retake break hasn't finished. */
export class CooldownError extends Error {
  constructor(readonly seconds: number) {
    super(`You can retake this test in ${Math.ceil(seconds / 60)} min.`);
  }
}

@Injectable({ providedIn: 'root' })
export class TestService {
  private db = inject(SupabaseService).client;
  private auth = inject(AuthService);

  /** Required tests the learner must pass before using the app (empty for admins). */
  readonly pending = signal<Test[]>([]);
  readonly hasPending = computed(() => this.pending().length > 0);

  constructor() {
    let previousUserId = this.auth.userId();
    effect(() => {
      const userId = this.auth.userId();
      if (userId === previousUserId) return;
      previousUserId = userId;
      this.pending.set([]);
    }, { allowSignalWrites: true });
  }

  // =============== Learner ===============
  async refreshPending(): Promise<Test[]> {
    if (!this.auth.userId() || this.auth.isAdmin()) {
      this.pending.set([]);
      return [];
    }
    const { data, error } = await this.db.rpc('my_pending_tests');
    if (error) {
      // Tests tables not installed yet → never lock the app because of it.
      console.error('[Tests] pending check failed', error);
      this.pending.set([]);
      return [];
    }
    this.pending.set((data ?? []) as Test[]);
    return this.pending();
  }

  async getTest(id: string): Promise<Test | null> {
    const { data, error } = await this.db.from('tests').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data as Test | null;
  }

  async myTests(): Promise<MyTestSummary[]> {
    const uid = this.auth.userId();
    const [tests, attempts] = await Promise.all([
      this.db.from('tests').select('*').neq('status', 'draft').order('published_at', { ascending: false }),
      this.db.from('test_attempts').select('*').eq('user_id', uid ?? '').order('started_at', { ascending: false }),
    ]);
    if (tests.error) throw tests.error;
    if (attempts.error) throw attempts.error;
    await this.refreshPending();
    const pendingIds = new Set(this.pending().map((t) => t.id));
    return (tests.data as Test[]).map((test) => {
      const list = (attempts.data as TestAttempt[]).filter((a) => a.test_id === test.id);
      const scores = list.map((a) => a.percent).filter((p): p is number => p !== null);
      const passed = list.some((a) => a.passed);
      return {
        test,
        attempts: list,
        best: scores.length ? Math.max(...scores.map(Number)) : null,
        passed,
        completed: passed || (test.unlock_rule === 'attempt' && list.some((a) => a.status !== 'in_progress')),
        inProgress: list.find((a) => a.status === 'in_progress') ?? null,
        awaitingReview: list.some((a) => a.status === 'submitted'),
        pending: pendingIds.has(test.id),
      };
    });
  }

  async myAttempts(testId: string): Promise<TestAttempt[]> {
    const { data, error } = await this.db.from('test_attempts').select('*')
      .eq('test_id', testId).eq('user_id', this.auth.userId() ?? '').order('started_at', { ascending: false });
    if (error) throw error;
    return data as TestAttempt[];
  }

  async startAttempt(testId: string): Promise<TestAttempt> {
    const { data, error } = await this.db.rpc('start_test_attempt', { p_test: testId });
    if (error) {
      const m = /COOLDOWN:(\d+)/.exec(error.message);
      if (m) throw new CooldownError(Number(m[1]));
      throw error;
    }
    return data as TestAttempt;
  }

  async getAttempt(id: string): Promise<TestAttempt | null> {
    const { data, error } = await this.db.from('test_attempts').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data as TestAttempt | null;
  }

  async getQuestions(testId: string): Promise<TestQuestion[]> {
    const { data, error } = await this.db.from('test_questions')
      .select('id, test_id, type, question, options, points, partial_credit, sort_order')
      .eq('test_id', testId).order('sort_order').order('created_at');
    if (error) throw error;
    return data as TestQuestion[];
  }

  async getAnswers(attemptId: string): Promise<TestAnswer[]> {
    const { data, error } = await this.db.from('test_answers').select('*').eq('attempt_id', attemptId);
    if (error) throw error;
    return data as TestAnswer[];
  }

  async saveAnswer(attemptId: string, questionId: string, answer: AnswerValue): Promise<void> {
    const { error } = await this.db.rpc('save_test_answer', { p_attempt: attemptId, p_question: questionId, p_answer: answer });
    if (error) throw error;
  }

  async submit(attemptId: string): Promise<TestAttempt> {
    const { data, error } = await this.db.rpc('submit_test_attempt', { p_attempt: attemptId });
    if (error) throw error;
    // Ask the AI to suggest scores for short answers (best effort).
    this.db.functions.invoke('ai-grade-short-answer', { body: { attempt_id: attemptId } }).catch(() => {});
    await this.refreshPending();
    return data as TestAttempt;
  }

  async getReview(attemptId: string): Promise<ReviewKey[]> {
    const { data, error } = await this.db.rpc('get_attempt_review', { p_attempt: attemptId });
    if (error) throw error;
    return (data ?? []) as ReviewKey[];
  }

  // =============== Admin ===============
  async listTests(): Promise<Test[]> {
    const { data, error } = await this.db.from('tests').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data as Test[];
  }

  async createTest(input: Partial<TestInput> & { title: string }): Promise<Test> {
    const { data, error } = await this.db.from('tests').insert(input).select().single();
    if (error) throw error;
    return data as Test;
  }

  async updateTest(id: string, patch: Partial<TestInput>): Promise<Test> {
    const { data, error } = await this.db.from('tests').update(patch).eq('id', id).select().single();
    if (error) throw error;
    return data as Test;
  }

  async deleteTest(id: string): Promise<void> {
    const { error } = await this.db.from('tests').delete().eq('id', id);
    if (error) throw error;
  }

  async getQuestionsWithKeys(testId: string): Promise<TestQuestionWithKey[]> {
    const { data, error } = await this.db.from('test_questions')
      .select('*, key:test_question_keys(*)').eq('test_id', testId).order('sort_order').order('created_at');
    if (error) throw error;
    return (data ?? []).map((q: any) => ({ ...q, key: Array.isArray(q.key) ? (q.key[0] ?? null) : q.key })) as TestQuestionWithKey[];
  }

  async saveQuestion(testId: string, q: Omit<TestQuestion, 'id' | 'test_id' | 'sort_order'> & { id?: string },
                     key: Omit<TestQuestionKey, 'question_id'>, sortOrder: number): Promise<void> {
    const row = { type: q.type, question: q.question, options: q.options, points: q.points, partial_credit: q.partial_credit };
    let id = q.id;
    if (id) {
      const { error } = await this.db.from('test_questions').update(row).eq('id', id);
      if (error) throw error;
    } else {
      const { data, error } = await this.db.from('test_questions').insert({ ...row, test_id: testId, sort_order: sortOrder }).select('id').single();
      if (error) throw error;
      id = data.id as string;
    }
    const { error } = await this.db.from('test_question_keys').upsert({ question_id: id, ...key }, { onConflict: 'question_id' });
    if (error) throw error;
  }

  async deleteQuestion(id: string): Promise<void> {
    const { error } = await this.db.from('test_questions').delete().eq('id', id);
    if (error) throw error;
  }

  async reorderQuestions(ids: string[]): Promise<void> {
    const res = await Promise.all(ids.map((id, i) => this.db.from('test_questions').update({ sort_order: i + 1 }).eq('id', id)));
    const failed = res.find((r) => r.error);
    if (failed?.error) throw failed.error;
  }

  async listLearners(): Promise<LearnerProfile[]> {
    const { data, error } = await this.db.from('profiles').select('id, full_name, email, created_at, is_admin').order('full_name');
    if (error) throw error;
    return (data as LearnerProfile[]).filter((p) => !p.is_admin);
  }

  async getAssignees(testId: string): Promise<string[]> {
    const { data, error } = await this.db.from('test_assignees').select('user_id').eq('test_id', testId);
    if (error) throw error;
    return (data ?? []).map((r: { user_id: string }) => r.user_id);
  }

  async setAssignees(testId: string, userIds: string[]): Promise<void> {
    const current = new Set(await this.getAssignees(testId));
    const next = new Set(userIds);
    const add = [...next].filter((id) => !current.has(id)).map((user_id) => ({ test_id: testId, user_id, assigned_by: this.auth.userId() }));
    const remove = [...current].filter((id) => !next.has(id));
    if (add.length) {
      const { error } = await this.db.from('test_assignees').insert(add);
      if (error) throw error;
    }
    if (remove.length) {
      const { error } = await this.db.from('test_assignees').delete().eq('test_id', testId).in('user_id', remove);
      if (error) throw error;
    }
  }

  async getAllAttempts(testId: string): Promise<TestAttempt[]> {
    const { data, error } = await this.db.from('test_attempts').select('*').eq('test_id', testId).order('started_at', { ascending: false });
    if (error) throw error;
    return data as TestAttempt[];
  }

  async getOverrides(testId: string): Promise<string[]> {
    const { data, error } = await this.db.from('test_unlock_overrides').select('user_id').eq('test_id', testId);
    if (error) throw error;
    return (data ?? []).map((r: { user_id: string }) => r.user_id);
  }

  async setOverride(testId: string, userId: string, on: boolean): Promise<void> {
    const { error } = on
      ? await this.db.from('test_unlock_overrides').insert({ test_id: testId, user_id: userId, granted_by: this.auth.userId() })
      : await this.db.from('test_unlock_overrides').delete().eq('test_id', testId).eq('user_id', userId);
    if (error && error.code !== '23505') throw error;
  }

  async gradeAnswer(attemptId: string, questionId: string, points: number, feedback: string | null): Promise<void> {
    const { error } = await this.db.rpc('admin_grade_answer', { p_attempt: attemptId, p_question: questionId, p_points: points, p_feedback: feedback });
    if (error) throw error;
  }

  async requestAiGrading(attemptId: string): Promise<void> {
    const { error } = await this.db.functions.invoke('ai-grade-short-answer', { body: { attempt_id: attemptId } });
    if (error) throw error;
  }

  async getAnswersForAttempts(attemptIds: string[]): Promise<TestAnswer[]> {
    if (!attemptIds.length) return [];
    const { data, error } = await this.db.from('test_answers').select('*').in('attempt_id', attemptIds);
    if (error) throw error;
    return data as TestAnswer[];
  }

  async deleteAttempt(attemptId: string): Promise<void> {
    const { error } = await this.db.from('test_attempts').delete().eq('id', attemptId);
    if (error) throw error;
  }
}
