import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { renderMarkdown } from './markdown';

/** Renders Markdown (GFM tables, code highlighting). Output is sanitized with DOMPurify. */
@Component({
  selector: 'app-markdown-viewer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="markdown prose prose-slate max-w-none dark:prose-invert" [class.prose-sm]="compact()" [innerHTML]="html()"></div>`,
})
export class MarkdownViewerComponent {
  private sanitizer = inject(DomSanitizer);
  readonly content = input<string>('');
  readonly compact = input(false);

  // DOMPurify already sanitized it; bypass so Angular keeps highlight.js class names.
  readonly html = computed<SafeHtml>(() => this.sanitizer.bypassSecurityTrustHtml(renderMarkdown(this.content())));
}
