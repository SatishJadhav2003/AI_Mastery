import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ThemeService } from '../../../core/services/theme.service';
import { IconComponent } from '../icon/icon.component';

/** Sun / moon button. `variant="row"` shows a full-width labelled row (for menus). */
@Component({
  selector: 'app-theme-toggle',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (variant() === 'row') {
      <button type="button" (click)="theme.toggle()"
              class="flex w-full items-center gap-2 rounded-control px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5">
        <app-icon [name]="isDark() ? 'sun' : 'moon'" [size]="16" />
        {{ isDark() ? 'Light mode' : 'Dark mode' }}
      </button>
    } @else {
      <button type="button" (click)="theme.toggle()" [attr.aria-label]="label()" [title]="label()"
              class="flex h-9 w-9 items-center justify-center rounded-control border border-slate-200 bg-white text-slate-500 transition hover:text-primary-600 dark:border-surface-dark-border dark:bg-surface-dark-card dark:text-slate-400 dark:hover:text-primary-300">
        <app-icon [name]="isDark() ? 'sun' : 'moon'" [size]="17" />
      </button>
    }
  `,
})
export class ThemeToggleComponent {
  readonly theme = inject(ThemeService);
  readonly variant = input<'icon' | 'row'>('icon');
  readonly isDark = computed(() => this.theme.theme() === 'dark');
  readonly label = computed(() => (this.isDark() ? 'Switch to light mode' : 'Switch to dark mode'));
}
