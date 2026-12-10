import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { istDate } from '../../../core/utils/daily';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** Small calendar tile showing a real date (India time) — replaces the 📅 emoji, which always shows "17". */
@Component({
  selector: 'app-date-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `
    <span class="flex flex-col overflow-hidden rounded-md border border-slate-200 bg-white text-center shadow-sm dark:border-surface-dark-border dark:bg-surface-dark-card"
          [style.width.px]="size()" [style.height.px]="size()">
      <span class="bg-red-500 font-semibold leading-none text-white" [style.font-size.px]="size() * 0.22" [style.padding-block.px]="size() * 0.06">{{ month() }}</span>
      <span class="flex flex-1 items-center justify-center font-bold leading-none text-slate-800 dark:text-slate-100" [style.font-size.px]="size() * 0.46">{{ day() }}</span>
    </span>
  `,
})
export class DateBadgeComponent {
  /** 'YYYY-MM-DD'; defaults to today in India time. */
  readonly date = input<string | null>(null);
  readonly size = input(28);

  private readonly parts = computed(() => (this.date() ?? istDate()).split('-').map(Number));
  readonly day = computed(() => this.parts()[2]);
  readonly month = computed(() => MONTHS[(this.parts()[1] ?? 1) - 1]);
}
