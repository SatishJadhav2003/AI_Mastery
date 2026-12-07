import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';
import { LogoComponent } from '../../shared/components/logo/logo.component';

/** Shell for login / signup: centered card on a glowing background. */
@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [RouterOutlet, LogoComponent, ThemeToggleComponent],
  template: `
    <div class="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10">
      <!-- background glow + grid -->
      <div class="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div class="absolute -top-40 left-1/2 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-primary/20 blur-[120px] dark:bg-primary/25"></div>
        <div class="absolute -bottom-40 right-0 h-[22rem] w-[22rem] rounded-full bg-secondary/15 blur-[120px]"></div>
        <div
          class="absolute inset-0 opacity-[0.04] dark:opacity-[0.07]"
          style="background-image: linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px); background-size: 40px 40px;"
        ></div>
      </div>

      <div class="absolute right-4 top-[max(1rem,env(safe-area-inset-top))]"><app-theme-toggle /></div>

      <div class="w-full max-w-md">
        <div class="mb-8 flex justify-center"><app-logo size="lg" /></div>
        <router-outlet />
        <p class="mt-8 text-center font-mono text-xs text-slate-400 dark:text-slate-500">
          learn what the job market actually needs
        </p>
      </div>
    </div>
  `,
})
export class AuthLayoutComponent {}
