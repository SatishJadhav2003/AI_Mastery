import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    title: 'Admin · AI Mastery',
    loadComponent: () => import('./content-manager/content-manager.component').then((m) => m.ContentManagerComponent),
  },
  {
    path: 'daily',
    title: 'Daily tasks · Admin',
    loadComponent: () => import('./daily/daily-list/daily-list.component').then((m) => m.DailyListComponent),
  },
  {
    path: 'daily/:id',
    title: 'Daily task · Admin',
    loadComponent: () => import('./daily/daily-builder/daily-builder.component').then((m) => m.DailyBuilderComponent),
  },
  {
    path: 'users',
    title: 'Learners · Admin',
    loadComponent: () => import('./users/user-list/user-list.component').then((m) => m.UserListComponent),
  },
  {
    path: 'users/:id',
    title: 'Learner · Admin',
    loadComponent: () => import('./users/user-detail/user-detail.component').then((m) => m.UserDetailComponent),
  },
  {
    path: 'questions',
    title: 'Questions · Admin',
    loadComponent: () => import('./questions/all-questions.component').then((m) => m.AllQuestionsComponent),
  },
  {
    path: 'reviews',
    title: 'Reviews · Admin',
    loadComponent: () => import('./reviews/review-queue.component').then((m) => m.ReviewQueueComponent),
  },
  {
    path: 'tests',
    title: 'Tests · Admin',
    loadComponent: () => import('./tests/test-list/test-list.component').then((m) => m.TestListComponent),
  },
  {
    path: 'tests/:id',
    title: 'Edit test · Admin',
    loadComponent: () => import('./tests/test-builder/test-builder.component').then((m) => m.TestBuilderComponent),
  },
  {
    path: 'tests/:id/results',
    title: 'Test results · Admin',
    loadComponent: () => import('./tests/test-results/test-results.component').then((m) => m.TestResultsComponent),
  },
  {
    path: 'topics/:id',
    title: 'Edit topic · AI Mastery',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./topic-editor/topic-editor.component').then((m) => m.TopicEditorComponent),
  },
];
