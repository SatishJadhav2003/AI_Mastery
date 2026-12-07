import { ChangeDetectionStrategy, Component, HostListener, input, output } from '@angular/core';
import { IconComponent } from '../icon/icon.component';

/**
 * Generic modal. Bottom sheet on phones, centered dialog on larger screens.
 * <app-modal [open]="isOpen()" title="Edit" (closed)="isOpen.set(false)"> ...content... <div modal-footer>buttons</div></app-modal>
 */
@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" [attr.aria-label]="title()">
        <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" (click)="closed.emit()"></div>
        <div class="relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-card border border-slate-200 bg-white shadow-2xl animate-toast-in dark:border-surface-dark-border dark:bg-surface-dark-card sm:rounded-card"
             [class]="size() === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-md'">
          <div class="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-surface-dark-border">
            <h2 class="text-base font-semibold">{{ title() }}</h2>
            <button type="button" class="-m-1 rounded-md p-1 text-slate-500 dark:text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/5"
                    (click)="closed.emit()" aria-label="Close"><app-icon name="x" /></button>
          </div>
          <div class="overflow-y-auto px-5 py-4"><ng-content /></div>
          <div class="flex justify-end gap-2 border-t border-slate-200 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] empty:hidden dark:border-surface-dark-border"><ng-content select="[modal-footer]" /></div>
        </div>
      </div>
    }
  `,
})
export class ModalComponent {
  readonly open = input(false);
  readonly title = input('');
  readonly size = input<'md' | 'lg'>('md');
  readonly closed = output<void>();

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.open()) this.closed.emit();
  }
}
