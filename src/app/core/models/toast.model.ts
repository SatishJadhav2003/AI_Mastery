export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  title?: string;
  /** Auto-dismiss after this many ms. 0 = stay until closed. Default 4000. */
  duration?: number;
}

export interface Toast {
  id: number;
  type: ToastType;
  message: string;
  title?: string;
  duration: number;
}
