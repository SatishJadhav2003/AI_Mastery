import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/guards/auth.guards';
import { contentLockGuard } from './core/guards/content-lock.guard';
import { AUTH_ROUTES } from './features/auth/auth.routes';
import { MainLayoutComponent } from './layouts/main-layout/main-layout.component';

export const routes: Routes = [
  // Bare "/" → dashboard (guards then send logged-out users to /login).
  // Must come first, otherwise "/" matches the empty auth layout below.
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },

  // Public (guest-only) pages
  ...AUTH_ROUTES,

  // Signed-in pages share the main layout (sidebar / bottom nav)
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        title: 'Dashboard · AI Mastery',
        loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      { path: 'topics', canActivate: [contentLockGuard], loadChildren: () => import('./features/topics/topics.routes').then((m) => m.TOPIC_ROUTES) },
      {
        path: 'interview',
        canActivate: [contentLockGuard],
        title: 'Interview Prep · AI Mastery',
        loadComponent: () => import('./features/interview/interview-prep.component').then((m) => m.InterviewPrepComponent),
      },
      {
        path: 'daily',
        title: 'Today · AI Mastery',
        loadComponent: () => import('./features/daily/daily.component').then((m) => m.DailyComponent),
      },
      {
        path: 'daily/:day',
        title: 'Daily task · AI Mastery',
        loadComponent: () => import('./features/daily/daily.component').then((m) => m.DailyComponent),
      },
      { path: 'tests', loadChildren: () => import('./features/tests/tests.routes').then((m) => m.TEST_ROUTES) },
      {
        path: 'admin',
        canActivate: [adminGuard],
        loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
      },
    ],
  },

  { path: '**', redirectTo: 'dashboard' },
];
