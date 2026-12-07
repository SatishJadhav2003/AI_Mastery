import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../core/constants/routes.const';
import { AuthService } from '../../core/services/auth.service';
import { LogoComponent } from '../../shared/components/logo/logo.component';

/** Placeholder home after login — real dashboard comes in a later phase. */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, LogoComponent],
  template: `
    <header class="border-b border-slate-200 dark:border-surface-dark-border">
      <div class="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <app-logo />
        <button type="button" class="btn-ghost" (click)="auth.signOut()">Log out</button>
      </div>
    </header>

    <main class="mx-auto max-w-5xl px-4 py-10">
      <div class="card p-6 sm:p-8">
        <p class="font-mono text-xs uppercase tracking-widest text-secondary-400">dashboard</p>
        <h1 class="mt-2 text-2xl font-bold sm:text-3xl">
          Hi {{ auth.profile()?.full_name || auth.user()?.email }} 👋
        </h1>
        <p class="mt-2 text-slate-500 dark:text-slate-400">You're logged in. Topics, progress and streaks are coming in the next phases.</p>

        <div class="mt-6 flex flex-wrap items-center gap-3">
          <span class="rounded-full px-3 py-1 font-mono text-xs"
                [class]="auth.isAdmin() ? 'bg-primary/15 text-primary-300' : 'bg-secondary/10 text-secondary-300'">
            role: {{ auth.isAdmin() ? 'admin' : 'user' }}
          </span>
          @if (auth.isAdmin()) {
            <a [routerLink]="routes.admin" class="link text-sm">Open admin panel →</a>
          }
        </div>
      </div>
    </main>
  `,
})
export class DashboardComponent {
  readonly auth = inject(AuthService);
  readonly routes = APP_ROUTES;
}
