import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent, IconName } from '../icon/icon.component';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col items-center justify-center rounded-card border border-dashed border-slate-300 px-6 py-12 text-center dark:border-surface-dark-border">
      <span class="mb-4 flex h-12 w-12 items-center justify-center rounded-card bg-primary/10 text-primary-600 dark:text-primary-300">
        <app-icon [name]="icon()" [size]="22" />
      </span>
      <h3 class="font-semibold text-slate-900 dark:text-white">{{ title() }}</h3>
      @if (message()) {
        <p class="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{{ message() }}</p>
      }
      <div class="mt-5 empty:hidden"><ng-content /></div>
    </div>
  `,
})
export class EmptyStateComponent {
  readonly icon = input<IconName>('layers');
  readonly title = input.required<string>();
  readonly message = input<string | null>(null);
}
