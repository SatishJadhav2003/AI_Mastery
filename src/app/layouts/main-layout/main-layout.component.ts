import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, effect, HostListener, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle.component';
import { LogoComponent } from '../../shared/components/logo/logo.component';
import { NAV_ITEMS, NavItem } from './nav-items';

/** Shell for signed-in pages: sidebar on desktop, top bar + bottom nav on phones. */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [NgTemplateOutlet, RouterOutlet, RouterLink, RouterLinkActive, IconComponent, LogoComponent, ThemeToggleComponent],
  templateUrl: './main-layout.component.html',
})
export class MainLayoutComponent {
  readonly auth = inject(AuthService);
  private toast = inject(ToastService);

  readonly menuOpen = signal(false);
  /** Mobile slide-in side menu. */
  readonly drawerOpen = signal(false);

  constructor() {
    // Close menus after navigating.
    inject(Router).events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => {
        this.drawerOpen.set(false);
        this.menuOpen.set(false);
      });

    // Stop the page behind the open menu from scrolling.
    effect(() => {
      document.body.style.overflow = this.drawerOpen() ? 'hidden' : '';
    });
  }

  readonly navItems = computed(() => NAV_ITEMS.filter((i) => !i.adminOnly || this.auth.isAdmin()));
  /** Bottom bar has room for 4 items. */
  readonly mobileItems = computed(() => {
    const items = this.navItems().filter((i) => !i.comingSoon);
    // 4 slots: admins get Admin instead of Tests (Tests stays in the ☰ menu).
    return (this.auth.isAdmin() ? items.filter((i) => i.label !== 'Tests') : items).slice(0, 4);
  });

  readonly displayName = computed(() => this.auth.profile()?.full_name || this.auth.user()?.email || '');
  readonly initials = computed(() =>
    this.displayName().split(/[\s@]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join(''),
  );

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
