import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    title: 'Admin · AI Mastery',
    loadComponent: () => import('./content-manager/content-manager.component').then((m) => m.ContentManagerComponent),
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
    path: 'topics/:id',
    title: 'Edit topic · AI Mastery',
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () => import('./topic-editor/topic-editor.component').then((m) => m.TopicEditorComponent),
  },
];
