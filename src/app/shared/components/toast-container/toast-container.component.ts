import { Component, inject } from '@angular/core';
import { ToastType } from '../../../core/models';
import { ToastService } from '../../../core/services/toast.service';

/** Renders all active toasts. Placed once in AppComponent. */
@Component({
  selector: 'app-toast-container',
  standalone: true,
  templateUrl: './toast-container.component.html',
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);

  readonly styles: Record<ToastType, { accent: string; icon: string; bar: string }> = {
    success: { accent: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10', bar: 'bg-emerald-500', icon: 'M5 13l4 4L19 7' },
    error: { accent: 'text-rose-600 dark:text-rose-400 bg-rose-500/10', bar: 'bg-rose-500', icon: 'M6 18L18 6M6 6l12 12' },
    warning: { accent: 'text-amber-600 dark:text-amber-400 bg-amber-500/10', bar: 'bg-amber-500', icon: 'M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z' },
    info: { accent: 'text-secondary-600 dark:text-secondary-400 bg-secondary-500/10', bar: 'bg-secondary-500', icon: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  };
}
