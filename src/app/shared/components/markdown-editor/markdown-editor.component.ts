import { Component, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MarkdownViewerComponent } from '../markdown-viewer/markdown-viewer.component';

/** Markdown textarea with a Write / Preview switch. Works with formControlName and ngModel. */
@Component({
  selector: 'app-markdown-editor',
  standalone: true,
  imports: [MarkdownViewerComponent],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MarkdownEditorComponent), multi: true }],
  template: `
    <div class="overflow-hidden rounded-control border border-slate-300 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30 dark:border-surface-dark-border"
         [class]="invalid() ? '!border-rose-500' : ''">
      <div class="flex items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 py-1 dark:border-surface-dark-border dark:bg-white/[0.02]">
        <button type="button" (click)="preview.set(false)" class="rounded-md px-2.5 py-1 text-xs font-medium"
                [class]="!preview() ? 'bg-white text-slate-900 shadow-sm dark:bg-white/10 dark:text-white' : 'text-slate-500 dark:text-slate-400'">Write</button>
        <button type="button" (click)="preview.set(true)" class="rounded-md px-2.5 py-1 text-xs font-medium"
                [class]="preview() ? 'bg-white text-slate-900 shadow-sm dark:bg-white/10 dark:text-white' : 'text-slate-500 dark:text-slate-400'">Preview</button>
        <span class="ml-auto hidden font-mono text-[10px] text-slate-400 sm:block">markdown</span>
      </div>
      @if (preview()) {
        <div class="min-h-[8rem] bg-white p-3.5 dark:bg-surface-dark" [style.min-height.rem]="rows() * 1.5">
          @if (value().trim()) { <app-markdown-viewer [content]="value()" [compact]="true" /> }
          @else { <p class="text-sm text-slate-400">Nothing to preview yet.</p> }
        </div>
      } @else {
        <textarea class="block w-full resize-y border-0 bg-white px-3.5 py-2.5 font-mono text-base leading-relaxed sm:text-[13px] text-slate-900 outline-none placeholder:text-slate-400 dark:bg-surface-dark dark:text-slate-100"
                  [rows]="rows()" [placeholder]="placeholder()" [value]="value()" [disabled]="disabled()"
                  (input)="onInput($any($event.target).value)" (blur)="onTouched()"></textarea>
      }
    </div>
  `,
})
export class MarkdownEditorComponent implements ControlValueAccessor {
  readonly rows = input(8);
  readonly placeholder = input('');
  readonly invalid = input(false);

  readonly value = signal('');
  readonly preview = signal(false);
  readonly disabled = signal(false);

  private onChange: (v: string) => void = () => {};
  onTouched: () => void = () => {};

  onInput(v: string) {
    this.value.set(v);
    this.onChange(v);
  }

  writeValue(v: string | null): void { this.value.set(v ?? ''); }
  registerOnChange(fn: (v: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.disabled.set(d); }
}
