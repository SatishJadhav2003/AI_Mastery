import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Shimmering placeholder. Size it with classes: <app-skeleton class="h-6 w-1/2" /> */
@Component({
  selector: 'app-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block animate-pulse bg-slate-200 dark:bg-white/5', '[class.rounded-card]': 'rounded() === "card"', '[class.rounded-control]': 'rounded() === "control"', '[class.rounded-full]': 'rounded() === "full"' },
  template: '',
})
export class SkeletonComponent {
  readonly rounded = input<'control' | 'card' | 'full'>('control');
}
