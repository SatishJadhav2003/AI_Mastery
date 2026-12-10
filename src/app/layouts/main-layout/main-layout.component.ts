import { DateBadgeComponent } from '../../shared/components/date-badge/date-badge.component';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, HostListener, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { DailyService } from '../../core/services/daily.service';
import { istDate } from '../../core/utils/daily';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';
import { LogoComponent } from '../../shared/components/logo/logo.component';
import { NAV_ITEMS, NavItem } from './nav-items';

/** Shell for signed-in pages: sidebar on desktop, top bar + bottom nav on phones. */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [DateBadgeComponent, NgTemplateOutlet, RouterOutlet, RouterLink, RouterLinkActive, IconComponent, LogoComponent, ThemeToggleComponent, ModalComponent, ProgressBarComponent],
  templateUrl: './main-layout.component.html',
})
export class MainLayoutComponent {
  readonly auth = inject(AuthService);
  readonly daily = inject(DailyService);
  private router = inject(Router);
  readonly url = signal(this.router.url);
  /** "Today's task" popup — shown once per day per device. */
  readonly dailyPopup = signal(false);
  readonly showDailyBanner = computed(() => this.daily.todayPending() && !this.url().startsWith('/daily') && !this.url().includes('/attempt/'));
  private toast = inject(ToastService);

  readonly menuOpen = signal(false);
  /** Mobile slide-in side menu. */
  readonly drawerOpen = signal(false);

  constructor() {
    // Close menus after navigating; refresh daily status (e.g. after finishing a topic).
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => {
        this.drawerOpen.set(false);
        this.menuOpen.set(false);
        this.url.set(this.router.url);
        if (this.daily.loaded() && !this.auth.isAdmin()) this.daily.reload().catch(() => {});
      });

    // Load today's task for learners and pop it up once a day.
    this.auth.ready.then(async () => {
      if (this.auth.isAdmin()) return;
      try { await this.daily.ensureLoaded(); } catch { return; }
      const key = `aim-daily-popup-${istDate()}`;
      let seen = false;
      try { seen = localStorage.getItem(key) === '1'; } catch { /* storage blocked */ }
      if (this.daily.todayPending() && !seen && !this.router.url.startsWith('/daily')) this.dailyPopup.set(true);
    });

    // Stop the page behind the open menu from scrolling.
    effect(() => {
      document.body.style.overflow = this.drawerOpen() ? 'hidden' : '';
    });
  }

  readonly navItems = computed(() => NAV_ITEMS.filter((i) => (!i.adminOnly || this.auth.isAdmin()) && (!i.learnerOnly || !this.auth.isAdmin())));
  /** Bottom bar has room for 4 items. */
  readonly mobileItems = computed(() => {
    const items = this.navItems().filter((i) => !i.comingSoon && (this.auth.isAdmin() || i.label !== 'Interview Prep'));
    // 4 slots: admins get Admin instead of Tests (Tests stays in the ☰ menu).
    return (this.auth.isAdmin() ? items.filter((i) => i.label !== 'Tests') : items).slice(0, 4);
  });

  readonly displayName = computed(() => this.auth.profile()?.full_name || this.auth.user()?.email || '');
  readonly initials = computed(() =>
    this.displayName().split(/[\s@]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join(''),
  );

  closeDailyPopup(go: boolean) {
    this.dailyPopup.set(false);
    try { localStorage.setItem(`aim-daily-popup-${istDate()}`, '1'); } catch { /* ignore */ }
    if (go) this.router.navigateByUrl('/daily');
  }

  soon(item: NavItem) {
    this.toast.info(`${item.label} is coming in a later phase.`, { title: 'Coming soon' });
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.drawerOpen.set(false);
    this.menuOpen.set(false);
  }

  @HostListener('document:click', ['$event'])
  closeMenu(e: MouseEvent) {
    if (!(e.target as HTMLElement).closest('[data-user-menu]')) this.menuOpen.set(false);
  }
}
