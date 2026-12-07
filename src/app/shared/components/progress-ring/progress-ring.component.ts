import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-progress-ring',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative" [style.width.px]="size()" [style.height.px]="size()">
      <svg [attr.viewBox]="'0 0 ' + size() + ' ' + size()" class="-rotate-90" [attr.width]="size()" [attr.height]="size()">
        <defs>
          <linearGradient id="ringGradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#6366F1" /><stop offset="100%" stop-color="#06B6D4" />
          </linearGradient>
        </defs>
        <circle [attr.cx]="c()" [attr.cy]="c()" [attr.r]="r()" fill="none" [attr.stroke-width]="stroke()"
                class="stroke-slate-200 dark:stroke-white/5" />
        <circle [attr.cx]="c()" [attr.cy]="c()" [attr.r]="r()" fill="none" stroke="url(#ringGradient)"
                [attr.stroke-width]="stroke()" stroke-linecap="round"
                [attr.stroke-dasharray]="circumference()" [attr.stroke-dashoffset]="offset()"
                style="transition: stroke-dashoffset 800ms ease-out" />
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center">
        <span class="font-mono text-2xl font-bold">{{ value() }}%</span>
        <span class="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">{{ label() }}</span>
      </div>
    </div>
  `,
})
export class ProgressRingComponent {
  readonly value = input(0);
  readonly label = input('complete');
  readonly size = input(132);
  readonly stroke = input(10);

  readonly c = computed(() => this.size() / 2);
  readonly r = computed(() => (this.size() - this.stroke()) / 2);
  readonly circumference = computed(() => 2 * Math.PI * this.r());
  readonly offset = computed(() => this.circumference() * (1 - Math.max(0, Math.min(100, this.value())) / 100));
}
