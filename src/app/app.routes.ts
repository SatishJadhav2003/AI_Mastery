import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/guards/auth.guards';
import { AUTH_ROUTES } from './features/auth/auth.routes';
import { MainLayoutComponent } from './layouts/main-layout/main-layout.component';

export const routes: Routes = [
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
      { path: 'topics', loadChildren: () => import('./features/topics/topics.routes').then((m) => m.TOPIC_ROUTES) },
      {
        path: 'interview',
        title: 'Interview Prep · AI Mastery',
        loadComponent: () => import('./features/interview/interview-prep.component').then((m) => m.InterviewPrepComponent),
      },
      {
        path: 'admin',
        canActivate: [adminGuard],
        loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
      },
    ],
  },

  { path: '**', redirectTo: 'dashboard' },
];
