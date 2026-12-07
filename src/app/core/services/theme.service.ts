import { DOCUMENT } from '@angular/common';
import { effect, inject, Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'aim-theme';
const THEME_COLORS: Record<Theme, string> = { light: '#F8FAFC', dark: '#080D1A' };

/**
 * Light / dark theme. Light is the default; the choice is remembered per device.
 * index.html applies the saved theme before Angular loads, so there's no flash.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private doc = inject(DOCUMENT);
  readonly theme = signal<Theme>(this.readSaved());

  constructor() {
    effect(() => this.apply(this.theme()));
  }

  toggle() {
    this.theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
  }

  set(theme: Theme) {
    this.theme.set(theme);
  }

  private apply(theme: Theme) {
    this.doc.documentElement.classList.toggle('dark', theme === 'dark');
    this.doc.documentElement.style.colorScheme = theme;
    this.doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* storage unavailable (private mode) — theme still works for this visit */
    }
  }

  private readSaved(): Theme {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }
}
