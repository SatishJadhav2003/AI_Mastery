import { Component, computed, HostListener, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { LogoComponent } from '../../shared/components/logo/logo.component';
import { NAV_ITEMS, NavItem } from './nav-items';

/** Shell for signed-in pages: sidebar on desktop, top bar + bottom nav on phones. */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, LogoComponent],
  templateUrl: './main-layout.component.html',
})
export class MainLayoutComponent {
  readonly auth = inject(AuthService);
  private toast = inject(ToastService);

  readonly menuOpen = signal(false);

  readonly navItems = computed(() => NAV_ITEMS.filter((i) => !i.adminOnly || this.auth.isAdmin()));
  /** Bottom bar has room for 4 items. */
  readonly mobileItems = computed(() => this.navItems().filter((i) => !i.comingSoon || i.label === 'Interview Prep').slice(0, 4));

  readonly displayName = computed(() => this.auth.profile()?.full_name || this.auth.user()?.email || '');
  readonly initials = computed(() =>
    this.displayName().split(/[\s@]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join(''),
  );

  soon(item: NavItem) {
    this.toast.info(`${item.label} is coming in a later phase.`, { title: 'Coming soon' });
  }

  @HostListener('document:click', ['$event'])
  closeMenu(e: MouseEvent) {
    if (!(e.target as HTMLElement).closest('[data-user-menu]')) this.menuOpen.set(false);
  }
}
