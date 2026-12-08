import { Routes } from '@angular/router';

export const TEST_ROUTES: Routes = [
  { path: '', title: 'My tests · AI Mastery', loadComponent: () => import('./my-tests/my-tests.component').then((m) => m.MyTestsComponent) },
  { path: ':id', title: 'Test · AI Mastery', loadComponent: () => import('./test-overview/test-overview.component').then((m) => m.TestOverviewComponent) },
  { path: ':id/attempt/:attemptId', title: 'Test · AI Mastery', loadComponent: () => import('./test-attempt/test-attempt.component').then((m) => m.TestAttemptComponent) },
];
