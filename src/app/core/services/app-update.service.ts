import { Injectable, inject } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';

/**
 * Picks up new deploys without closing every tab:
 * checks for a new version on start, when the tab comes back, and every 30 min.
 * When one is ready it loads it on the next page change (never mid-page, so typed answers aren't lost),
 * or straight away if the tab is in the background.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly sw = inject(SwUpdate);
  private readonly router = inject(Router);
  private ready = false;

  init() {
    if (!this.sw.isEnabled) return;

    this.sw.versionUpdates.pipe(filter((e) => e.type === 'VERSION_READY')).subscribe(() => {
      this.ready = true;
      if (document.visibilityState === 'hidden' && this.safeToReload()) location.reload();
    });

    // Broken cache (rare): reload to get a clean copy.
    this.sw.unrecoverable.subscribe(() => location.reload());

    this.router.events.pipe(filter((e) => e instanceof NavigationStart)).subscribe((e) => {
      if (this.ready) location.assign((e as NavigationStart).url);
    });

    const check = () => this.sw.checkForUpdate().catch(() => {});
    check();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
      else if (this.ready && this.safeToReload()) location.reload();
    });
    setInterval(check, 30 * 60 * 1000);
  }

  /** Never reload in the background during a test attempt. */
  private safeToReload() {
    return !this.router.url.includes('/attempt/');
  }
}
