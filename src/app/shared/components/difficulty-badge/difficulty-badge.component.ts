import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Difficulty } from '../../../core/models';

@Component({
  selector: 'app-difficulty-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[11px] font-medium capitalize"
          [class]="styles[level()]">{{ level() }}</span>
  `,
})
export class DifficultyBadgeComponent {
  readonly level = input.required<Difficulty>();
  readonly styles: Record<Difficulty, string> = {
    beginner: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    intermediate: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    advanced: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  };
}
