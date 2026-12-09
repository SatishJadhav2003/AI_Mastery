import { inject, Injectable } from '@angular/core';
import {
  AdminUsersData, AnswerRow, LearnerProfile, LearnerSummary, ModuleAccess, ModuleProgressForUser, ProgressRow, Test, TestAttempt,
} from '../models';
import { computeStreak, dayViews, istDate } from '../utils/daily';
import { AuthService } from './auth.service';
import { DailyService } from './daily.service';
import { ContentService } from './content.service';
import { SupabaseService } from './supabase.service';

/** Admin-only: learners' progress overview and per-learner module access. */
@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private db = inject(SupabaseService).client;
  private content = inject(ContentService);
  private auth = inject(AuthService);
  private daily = inject(DailyService);

  async load(): Promise<AdminUsersData> {
    // Daily data is optional (009 may not be installed yet).
    const dailyData = Promise.all([
      this.daily.listPlans().catch(() => []), this.daily.allAssignees().catch(() => []), this.daily.allCompletions().catch(() => []),
    ]);
    const [profiles, modules, access, progress, tests, attempts, answers, ai] = await Promise.all([
      this.db.from('profiles').select('id, full_name, email, created_at, is_admin').order('full_name'),
      this.content.getModulesWithTopics(),
      this.db.from('user_module_access').select('user_id, module_id, source, granted_at'),
      this.db.from('user_topic_progress').select('user_id, topic_id, completed_at, last_viewed_at'),
      this.db.from('tests').select('*').neq('status', 'draft'),
      this.db.from('test_attempts').select('*'),
      this.db.from('user_question_answers').select('user_id, question_id, answer_text, self_rating, submitted_for_review_at, updated_at'),
      this.db.from('answer_ai_feedback').select('user_id, score'),
    ]);
    for (const r of [profiles, access, progress, tests, attempts, answers, ai]) if (r.error) throw r.error;
    const [dailyPlans, dailyAssignees, dailyCompletions] = await dailyData;
    return {
      dailyPlans: dailyPlans.filter((p) => p.status === 'published'),
      dailyAssignees,
      dailyCompletions,
      // Everyone, admins first (admins see all content, so their stats count every published module).
      learners: [...(profiles.data as LearnerProfile[])].sort((a, b) => Number(b.is_admin) - Number(a.is_admin)),
      modules,
      access: access.data as ModuleAccess[],
      progress: progress.data as ProgressRow[],
      tests: tests.data as Test[],
      attempts: attempts.data as TestAttempt[],
      answers: answers.data as AnswerRow[],
      aiScores: ai.data as { user_id: string; score: number }[],
    };
  }

  // ---------- Derived views ----------
  moduleProgress(d: AdminUsersData, userId: string): ModuleProgressForUser[] {
    const done = new Set(d.progress.filter((p) => p.user_id === userId && p.completed_at).map((p) => p.topic_id));
    return d.modules.map((module) => {
      const published = module.topics.filter((t) => t.is_published);
      const completed = published.filter((t) => done.has(t.id)).length;
      return {
        module,
        access: d.access.find((a) => a.user_id === userId && a.module_id === module.id) ?? null,
        publishedTopics: published.length,
        completed,
        percent: published.length ? Math.round((completed / published.length) * 100) : 0,
      };
    });
  }

  summary(d: AdminUsersData, learner: LearnerProfile): LearnerSummary {
    const mods = this.moduleProgress(d, learner.id).filter((m) => m.module.is_published);
    const open = learner.is_admin ? mods : mods.filter((m) => m.access);
    const topicsAvailable = open.reduce((s, m) => s + m.publishedTopics, 0);
    const topicsCompleted = open.reduce((s, m) => s + m.completed, 0);
    const attempts = d.attempts.filter((a) => a.user_id === learner.id);
    const testIds = new Set(attempts.map((a) => a.test_id));
    const passedIds = new Set(attempts.filter((a) => a.passed).map((a) => a.test_id));
    const answers = d.answers.filter((a) => a.user_id === learner.id);
    const scores = d.aiScores.filter((s) => s.user_id === learner.id).map((s) => s.score);
    const times = [
      ...d.progress.filter((p) => p.user_id === learner.id).map((p) => p.last_viewed_at),
      ...answers.map((a) => a.updated_at),
      ...attempts.map((a) => a.submitted_at ?? a.started_at),
    ].filter(Boolean).sort();
    const today = istDate();
    const plans = d.dailyPlans.filter((p) => p.day <= today && this.daily.assignedLearners(p, [learner], d.dailyAssignees).length > 0);
    const views = dayViews(plans, d.dailyCompletions.filter((c) => c.user_id === learner.id), today);
    const streak = computeStreak(views);
    return {
      learner,
      streak: streak.current,
      bestStreak: streak.best,
      dailyDone: views.filter((v) => v.status === 'done' || v.status === 'late').length,
      dailyMissed: views.filter((v) => v.status === 'missed').length,
      dailyTotal: views.length,
      modulesUnlocked: open.length,
      modulesPublished: mods.length,
      topicsCompleted,
      topicsAvailable,
      percent: topicsAvailable ? Math.round((topicsCompleted / topicsAvailable) * 100) : 0,
      testsPassed: passedIds.size,
      testsTaken: testIds.size,
      answered: answers.filter((a) => a.answer_text.trim()).length,
      awaitingReview: answers.filter((a) => a.submitted_for_review_at).length,
      avgAi: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
      lastActive: times.length ? times[times.length - 1] : null,
    };
  }

  testsFor(d: AdminUsersData, userId: string): { test: Test; attempts: TestAttempt[]; best: number | null; passed: boolean }[] {
    return d.tests.map((test) => {
      const attempts = d.attempts.filter((a) => a.user_id === userId && a.test_id === test.id);
      const scores = attempts.filter((a) => a.percent !== null).map((a) => Number(a.percent));
      return { test, attempts, best: scores.length ? Math.max(...scores) : null, passed: attempts.some((a) => a.passed) };
    }).filter((t) => t.attempts.length);
  }

  // ---------- Access management ----------
  async grant(userId: string, moduleIds: string[]): Promise<void> {
    if (!moduleIds.length) return;
    const rows = moduleIds.map((module_id) => ({ user_id: userId, module_id, source: 'manual', granted_by: this.auth.userId() }));
    const { error } = await this.db.from('user_module_access').upsert(rows, { onConflict: 'user_id,module_id', ignoreDuplicates: true });
    if (error) throw error;
  }

  async revoke(userId: string, moduleId: string): Promise<void> {
    const { error } = await this.db.from('user_module_access').delete().eq('user_id', userId).eq('module_id', moduleId);
    if (error) throw error;
  }
}

export type { AnswerRow, ProgressRow };
