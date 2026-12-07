import { computed, effect, inject, Injectable, signal } from '@angular/core';
import {
  AiFeedback, AnswerReview, InterviewQuestion, QuestionInput, QuestionState, ReviewQueueItem, ReviewRating, SelfRating, UserAnswer,
} from '../models';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

const Q_FIELDS = 'id, topic_id, question, answer, difficulty, type, tags, note, sort_order, is_published, created_at, updated_at';

/**
 * Interview questions + the current learner's answers, reviews, AI feedback and bookmarks.
 * Learner state is cached in one signal map (question_id → QuestionState).
 */
@Injectable({ providedIn: 'root' })
export class InterviewService {
  private db = inject(SupabaseService).client;
  private auth = inject(AuthService);

  // ---------- Learner state cache ----------
  readonly state = signal<Map<string, QuestionState>>(new Map());
  readonly stateLoaded = signal(false);
  private stateLoading: Promise<void> | null = null;

  /** All published questions (or every question for admins), cached for the Interview Prep page. */
  readonly questions = signal<InterviewQuestion[]>([]);
  readonly questionsLoaded = signal(false);
  private questionsLoading: Promise<void> | null = null;

  readonly unseenReviews = computed(() => [...this.state().values()].filter((s) => s.review && !s.review.seen_at).length);

  constructor() {
    // Reset cached data only when a *different* user signs in/out.
    // (Skips the first run so it can't wipe data that a page already loaded.)
    let previousUserId = this.auth.userId();
    effect(() => {
      const userId = this.auth.userId();
      if (userId === previousUserId) return;
      previousUserId = userId;
      this.state.set(new Map());
      this.stateLoaded.set(false);
      this.stateLoading = null;
      this.questions.set([]);
      this.questionsLoaded.set(false);
      this.questionsLoading = null;
    }, { allowSignalWrites: true });
  }

  stateOf(questionId: string): QuestionState {
    return this.state().get(questionId) ?? { answer: null, review: null, ai: null, bookmarked: false };
  }

  private patchState(questionId: string, patch: Partial<QuestionState>) {
    this.state.update((m) => new Map(m).set(questionId, { ...this.stateOf(questionId), ...patch }));
  }

  ensureStateLoaded(): Promise<void> {
    if (this.stateLoaded()) return Promise.resolve();
    this.stateLoading ??= this.loadState().finally(() => (this.stateLoading = null));
    return this.stateLoading;
  }

  private async loadState() {
    const uid = this.auth.user()?.id;
    if (!uid) return;
    const [answers, reviews, ai, bookmarks] = await Promise.all([
      this.db.from('user_question_answers').select('*').eq('user_id', uid),
      this.db.from('answer_reviews').select('*').eq('user_id', uid),
      this.db.from('answer_ai_feedback').select('*').eq('user_id', uid),
      this.db.from('user_question_bookmarks').select('question_id').eq('user_id', uid),
    ]);
    for (const r of [answers, reviews, ai, bookmarks]) if (r.error) throw r.error;

    const map = new Map<string, QuestionState>();
    const get = (id: string) => map.get(id) ?? map.set(id, { answer: null, review: null, ai: null, bookmarked: false }).get(id)!;
    (answers.data as UserAnswer[]).forEach((a) => (get(a.question_id).answer = a));
    (reviews.data as AnswerReview[]).forEach((r) => (get(r.question_id).review = r));
    (ai.data as AiFeedback[]).forEach((f) => (get(f.question_id).ai = f));
    (bookmarks.data as { question_id: string }[]).forEach((b) => (get(b.question_id).bookmarked = true));
    this.state.set(map);
    this.stateLoaded.set(true);
  }

  // ---------- Questions (read) ----------
  async getQuestionsForTopic(topicId: string): Promise<InterviewQuestion[]> {
    const { data, error } = await this.db.from('interview_questions').select(Q_FIELDS).eq('topic_id', topicId).order('sort_order').order('created_at');
    if (error) throw error;
    return data as InterviewQuestion[];
  }

  ensureQuestionsLoaded(): Promise<void> {
    if (this.questionsLoaded()) return Promise.resolve();
    this.questionsLoading ??= (async () => {
      const { data, error } = await this.db.from('interview_questions').select(Q_FIELDS).order('sort_order');
      if (error) throw error;
      this.questions.set(data as InterviewQuestion[]);
      this.questionsLoaded.set(true);
    })().finally(() => (this.questionsLoading = null));
    return this.questionsLoading;
  }

  invalidateQuestions() {
    this.questionsLoaded.set(false);
    this.questions.set([]);
  }

  // ---------- Learner actions ----------
  /** Upsert the learner's own answer row (partial). Returns the saved row. */
  async saveAnswer(questionId: string, patch: Partial<Pick<UserAnswer, 'answer_text' | 'self_rating' | 'revealed_at' | 'submitted_for_review_at'>>): Promise<UserAnswer> {
    const uid = this.auth.user()?.id;
    if (!uid) throw new Error('Not signed in');
    const existing = this.stateOf(questionId).answer;
    const row = {
      user_id: uid,
      question_id: questionId,
      answer_text: existing?.answer_text ?? '',
      self_rating: existing?.self_rating ?? null,
      revealed_at: existing?.revealed_at ?? null,
      submitted_for_review_at: existing?.submitted_for_review_at ?? null,
      ...patch,
    };
    const { data, error } = await this.db.from('user_question_answers').upsert(row, { onConflict: 'user_id,question_id' }).select().single();
    if (error) throw error;
    this.patchState(questionId, { answer: data as UserAnswer });
    return data as UserAnswer;
  }

  reveal(questionId: string) {
    if (this.stateOf(questionId).answer?.revealed_at) return Promise.resolve(this.stateOf(questionId).answer!);
    return this.saveAnswer(questionId, { revealed_at: new Date().toISOString() });
  }

  /** Sends the answer for admin review, then asks the AI for feedback (automatic). */
  async submitForReview(questionId: string, answerText: string): Promise<void> {
    await this.saveAnswer(questionId, { answer_text: answerText, submitted_for_review_at: new Date().toISOString() });
  }

  async requestAiFeedback(questionId: string): Promise<AiFeedback> {
    const { data, error } = await this.db.functions.invoke('ai-answer-feedback', { body: { question_id: questionId } });
    if (error) {
      // Surface the function's own error message when there is one.
      let message = error.message;
      try {
        const body = await (error as { context?: Response }).context?.json();
        if (body?.error) message = body.error;
      } catch { /* keep generic message */ }
      throw new Error(message);
    }
    const feedback = (data as { feedback: AiFeedback }).feedback;
    this.patchState(questionId, { ai: feedback });
    return feedback;
  }

  async setBookmark(questionId: string, on: boolean) {
    const uid = this.auth.user()?.id;
    if (!uid) throw new Error('Not signed in');
    this.patchState(questionId, { bookmarked: on });
    const { error } = on
      ? await this.db.from('user_question_bookmarks').insert({ user_id: uid, question_id: questionId })
      : await this.db.from('user_question_bookmarks').delete().eq('user_id', uid).eq('question_id', questionId);
    if (error && error.code !== '23505') {
      this.patchState(questionId, { bookmarked: !on });
      throw error;
    }
  }

  async markReviewsSeen(questionIds: string[]) {
    const unseen = questionIds.filter((id) => { const r = this.stateOf(id).review; return r && !r.seen_at; });
    if (!unseen.length) return;
    const now = new Date().toISOString();
    unseen.forEach((id) => this.patchState(id, { review: { ...this.stateOf(id).review!, seen_at: now } }));
    const { error } = await this.db.rpc('mark_reviews_seen', { p_question_ids: unseen });
    if (error) console.error('[Interview] mark seen failed', error);
  }

  async aiUsageToday(): Promise<number> {
    const uid = this.auth.user()?.id;
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await this.db.from('ai_feedback_usage').select('count').eq('user_id', uid ?? '').eq('day', today).maybeSingle();
    return data?.count ?? 0;
  }

  // ---------- Admin: questions ----------
  async createQuestion(topicId: string, input: QuestionInput, sortOrder: number): Promise<InterviewQuestion> {
    const { data, error } = await this.db.from('interview_questions').insert({ ...input, topic_id: topicId, sort_order: sortOrder }).select(Q_FIELDS).single();
    if (error) throw error;
    this.invalidateQuestions();
    return data as InterviewQuestion;
  }

  async updateQuestion(id: string, patch: Partial<QuestionInput & { topic_id: string }>): Promise<void> {
    const { error } = await this.db.from('interview_questions').update(patch).eq('id', id);
    if (error) throw error;
    this.invalidateQuestions();
  }

  async deleteQuestion(id: string): Promise<void> {
    const { error } = await this.db.from('interview_questions').delete().eq('id', id);
    if (error) throw error;
    this.invalidateQuestions();
  }

  async reorderQuestions(ids: string[]): Promise<void> {
    const results = await Promise.all(ids.map((id, i) => this.db.from('interview_questions').update({ sort_order: i + 1 }).eq('id', id)));
    const failed = results.find((r) => r.error);
    if (failed?.error) throw failed.error;
    this.invalidateQuestions();
  }

  // ---------- Admin: reviews ----------
  async getSubmittedAnswers(questionId?: string): Promise<ReviewQueueItem[]> {
    let q = this.db
      .from('user_question_answers')
      .select(`*, profile:profiles(full_name, email), question:interview_questions(id, question, answer, topic_id, difficulty, type), review:answer_reviews(*), ai:answer_ai_feedback(*)`)
      .order('submitted_for_review_at', { ascending: true });
    q = questionId ? q.eq('question_id', questionId).neq('answer_text', '') : q.not('submitted_for_review_at', 'is', null);
    const { data, error } = await q;
    if (error) throw error;
    // One-to-one embeds may come back as arrays depending on detected relationship.
    return (data ?? []).map((r: any) => ({
      ...r,
      review: Array.isArray(r.review) ? (r.review[0] ?? null) : r.review,
      ai: Array.isArray(r.ai) ? (r.ai[0] ?? null) : r.ai,
    })) as ReviewQueueItem[];
  }

  async countAwaitingReview(): Promise<number> {
    const items = await this.getSubmittedAnswers();
    return items.filter((i) => !i.review || i.review.reviewed_at < i.submitted_for_review_at!).length;
  }

  async saveReview(userId: string, questionId: string, feedback: string, rating: ReviewRating): Promise<AnswerReview> {
    const { data, error } = await this.db
      .from('answer_reviews')
      .upsert({
        user_id: userId, question_id: questionId, feedback, rating,
        reviewer_id: this.auth.user()?.id, reviewed_at: new Date().toISOString(), seen_at: null,
      }, { onConflict: 'user_id,question_id' })
      .select()
      .single();
    if (error) throw error;
    return data as AnswerReview;
  }
}

export type { SelfRating };
