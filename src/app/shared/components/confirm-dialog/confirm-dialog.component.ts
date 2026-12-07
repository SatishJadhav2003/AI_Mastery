import { Component, inject } from '@angular/core';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ModalComponent } from '../modal/modal.component';

/** Rendered once in AppComponent; driven by ConfirmService. */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [ModalComponent],
  template: `
    @let c = confirm.pending();
    <app-modal [open]="!!c" [title]="c?.title ?? ''" (closed)="confirm.respond(false)">
      <p class="text-sm text-slate-600 dark:text-slate-300">{{ c?.message }}</p>
      <div modal-footer class="flex gap-2">
        <button type="button" class="btn-ghost" (click)="confirm.respond(false)">{{ c?.cancelText ?? 'Cancel' }}</button>
        <button type="button" class="btn text-white" [class]="c?.danger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-primary hover:bg-primary-600'"
                (click)="confirm.respond(true)">{{ c?.confirmText ?? 'Confirm' }}</button>
      </div>
    </app-modal>
  `,
})
export class ConfirmDialogComponent {
  readonly confirm = inject(ConfirmService);
}
