import { Routes } from '@angular/router';
import { guestGuard } from '../../core/guards/auth.guards';
import { AuthLayoutComponent } from '../../layouts/auth-layout/auth-layout.component';

export const AUTH_ROUTES: Routes = [
  {
    path: '',
    component: AuthLayoutComponent,
    canActivate: [guestGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'login' },
      { path: 'login', title: 'Log in · AI Mastery', loadComponent: () => import('./login/login.component').then((m) => m.LoginComponent) },
      { path: 'signup', title: 'Sign up · AI Mastery', loadComponent: () => import('./signup/signup.component').then((m) => m.SignupComponent) },
    ],
  },
];
