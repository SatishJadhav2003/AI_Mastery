import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../core/constants/routes.const';

/** Placeholder admin area (guarded by adminGuard). Built out in later phases. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="mx-auto max-w-5xl px-4 py-10">
      <a [routerLink]="routes.dashboard" class="link text-sm">← Back to dashboard</a>
      <div class="card mt-4 p-6 sm:p-8">
        <p class="font-mono text-xs uppercase tracking-widest text-primary-400">admin</p>
        <h1 class="mt-2 text-2xl font-bold">Admin panel</h1>
        <p class="mt-2 text-slate-500 dark:text-slate-400">Topic, test and user management will live here.</p>
      </div>
    </main>
  `,
})
export class AdminComponent {
  readonly routes = APP_ROUTES;
}
