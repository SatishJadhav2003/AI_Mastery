import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { InterviewService } from '../../../core/services/interview.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';

/** Content / Questions / Reviews switcher shown at the top of admin pages. */
@Component({
  selector: 'app-admin-tabs',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  template: `
    <nav class="mb-6 grid grid-cols-5 gap-0.5 rounded-card sm:flex border border-slate-200 bg-white p-1 dark:border-surface-dark-border dark:bg-surface-dark-card" aria-label="Admin sections">
      @for (tab of tabs; track tab.path) {
        <a [routerLink]="tab.path" routerLinkActive="!bg-primary/10 !text-primary-700 dark:!text-primary-300" [routerLinkActiveOptions]="{ exact: tab.exact }"
           class="flex min-w-0 items-center justify-center gap-1.5 rounded-control px-0.5 py-2 text-[12px] font-medium sm:px-3.5 sm:text-sm sm:justify-start sm:gap-2 sm:px-3.5 text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
          <app-icon [name]="tab.icon" [size]="16" class="hidden sm:inline-flex" /> <span class="truncate">{{ tab.label }}</span>
          @if (tab.label === 'Reviews' && awaiting() > 0) {
            <span class="rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white">{{ awaiting() }}</span>
          }
        </a>
      }
    </nav>
  `,
})
export class AdminTabsComponent implements OnInit {
  private interview = inject(InterviewService);
  readonly awaiting = signal(0);
  readonly tabs = [
    { label: 'Users', path: APP_ROUTES.adminUsers, icon: 'users' as const, exact: false },
    { label: 'Content', path: APP_ROUTES.admin, icon: 'layers' as const, exact: true },
    { label: 'Questions', path: APP_ROUTES.adminQuestions, icon: 'mic' as const, exact: false },
    { label: 'Reviews', path: APP_ROUTES.adminReviews, icon: 'inbox' as const, exact: false },
    { label: 'Tests', path: APP_ROUTES.adminTests, icon: 'clipboard' as const, exact: false },
  ];

  async ngOnInit() {
    try {
      this.awaiting.set(await this.interview.countAwaitingReview());
    } catch { /* badge is optional */ }
  }
}
