import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { isValidYouTubeId } from '../../../core/utils/youtube';
import { IconComponent } from '../icon/icon.component';

/**
 * Lightweight YouTube embed: shows the thumbnail first and only loads the iframe on click
 * (faster pages, no YouTube tracking until played). Uses youtube-nocookie.com.
 */
@Component({
  selector: 'app-youtube-player',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative aspect-video w-full overflow-hidden rounded-card border border-slate-200 bg-black dark:border-surface-dark-border">
      @if (!valid()) {
        <div class="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">Invalid video</div>
      } @else if (playing()) {
        <iframe class="absolute inset-0 h-full w-full" [src]="embedUrl()" [title]="title() || 'YouTube video'"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
      } @else {
        <button type="button" class="group absolute inset-0 h-full w-full" (click)="playing.set(true)"
                [attr.aria-label]="'Play video: ' + (title() || 'YouTube video')">
          <img [src]="thumbnail()" alt="" loading="lazy" class="h-full w-full object-cover opacity-80 transition group-hover:opacity-100" />
          <span class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent"></span>
          <span class="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-white shadow-2xl shadow-primary/50 transition group-hover:scale-110">
            <app-icon name="play" [size]="26" />
          </span>
          @if (title()) {
            <span class="absolute inset-x-0 bottom-0 p-4 text-left text-sm font-semibold text-white">{{ title() }}</span>
          }
        </button>
      }
    </div>
  `,
})
export class YoutubePlayerComponent {
  private sanitizer = inject(DomSanitizer);
  readonly videoId = input.required<string>();
  readonly title = input<string | null>(null);
  readonly playing = signal(false);

  readonly valid = computed(() => isValidYouTubeId(this.videoId()));
  readonly thumbnail = computed(() => `https://i.ytimg.com/vi/${this.videoId()}/hqdefault.jpg`);
  // Safe: videoId is validated against /^[A-Za-z0-9_-]{11}$/ before use.
  readonly embedUrl = computed<SafeResourceUrl>(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${this.videoId()}?autoplay=1&rel=0&modestbranding=1`,
    ),
  );
}
