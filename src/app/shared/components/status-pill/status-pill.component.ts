import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { QuestionStatus, STATUS_LABELS } from '../../../core/models';

@Component({
  selector: 'app-status-pill',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold" [class]="styles[status()]">{{ labels[status()] }}</span>`,
})
export class StatusPillComponent {
  readonly status = input.required<QuestionStatus>();
  readonly labels = STATUS_LABELS;
  readonly styles: Record<QuestionStatus, string> = {
    not_started: 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400',
    viewed: 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300',
    attempted: 'bg-primary/10 text-primary-600 dark:text-primary-300',
    awaiting_review: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    reviewed: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  };
}
