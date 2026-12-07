import { Injectable, signal } from '@angular/core';
import { Toast, ToastOptions, ToastType } from '../models';

/**
 * Global toast notifications.
 * Usage: inject(ToastService).success('Saved!') / .error('Something broke', { title: 'Oops' })
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private static readonly MAX_VISIBLE = 4;
  private nextId = 1;
  private timers = new Map<number, ReturnType<typeof setTimeout>>();

  readonly toasts = signal<Toast[]>([]);

  success(message: string, options?: ToastOptions) { return this.show('success', message, options); }
  error(message: string, options?: ToastOptions) { return this.show('error', message, { duration: 6000, ...options }); }
  warning(message: string, options?: ToastOptions) { return this.show('warning', message, options); }
  info(message: string, options?: ToastOptions) { return this.show('info', message, options); }

  show(type: ToastType, message: string, options: ToastOptions = {}): number {
    const toast: Toast = {
      id: this.nextId++,
      type,
      message,
      title: options.title,
      duration: options.duration ?? 4000,
    };

    this.toasts.update((list) => {
      const next = [...list, toast];
      // Drop the oldest toasts if too many stack up.
      while (next.length > ToastService.MAX_VISIBLE) this.clearTimer(next.shift()!.id);
      return next;
    });

    if (toast.duration > 0) {
      this.timers.set(toast.id, setTimeout(() => this.dismiss(toast.id), toast.duration));
    }
    return toast.id;
  }

  dismiss(id: number): void {
    this.clearTimer(id);
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  clear(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    this.toasts.set([]);
  }

  private clearTimer(id: number) {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
  }
}
