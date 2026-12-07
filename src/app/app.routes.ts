import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './core/guards/auth.guards';
import { AUTH_ROUTES } from './features/auth/auth.routes';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },

  // Public (guest-only) pages
  ...AUTH_ROUTES,

  // Signed-in pages
  {
    path: 'dashboard',
    title: 'Dashboard · AI Mastery',
    canActivate: [authGuard],
    loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },

  // Admin-only pages
  {
    path: 'admin',
    title: 'Admin · AI Mastery',
    canActivate: [adminGuard],
    loadComponent: () => import('./features/admin/admin.component').then((m) => m.AdminComponent),
  },

  { path: '**', redirectTo: 'dashboard' },
];
