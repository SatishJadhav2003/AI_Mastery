import { Component, input } from '@angular/core';

@Component({
  selector: 'app-logo',
  standalone: true,
  template: `
    <div class="flex items-center gap-2.5">
      <span
        class="flex items-center justify-center rounded-control bg-gradient-to-br from-primary to-secondary font-mono font-bold text-white shadow-lg shadow-primary/30"
        [class]="size() === 'lg' ? 'h-11 w-11 text-base' : 'h-9 w-9 text-sm'"
      >AI</span>
      <span class="font-bold tracking-tight text-slate-900 dark:text-white" [class]="size() === 'lg' ? 'text-2xl' : 'text-lg'">
        AI <span class="bg-gradient-to-r from-primary-400 to-secondary-400 bg-clip-text text-transparent">Mastery</span>
      </span>
    </div>
  `,
})
export class LogoComponent {
  readonly size = input<'md' | 'lg'>('md');
}
