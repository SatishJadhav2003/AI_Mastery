import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-progress-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/5" [class]="size() === 'sm' ? 'h-1.5' : 'h-2.5'"
         role="progressbar" [attr.aria-valuenow]="clamped()" aria-valuemin="0" aria-valuemax="100">
      <div class="h-full rounded-full bg-gradient-to-r from-primary to-secondary transition-all duration-700 ease-out"
           [style.width.%]="clamped()"></div>
    </div>
  `,
})
export class ProgressBarComponent {
  readonly value = input(0);
  readonly size = input<'sm' | 'md'>('md');
  readonly clamped = computed(() => Math.max(0, Math.min(100, this.value())));
}
