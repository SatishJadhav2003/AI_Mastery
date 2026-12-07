import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../core/constants/routes.const';
import { TopicWithBlocks } from '../../../core/models';
import { AuthService } from '../../../core/services/auth.service';
import { CatalogService } from '../../../core/services/catalog.service';
import { ContentService } from '../../../core/services/content.service';
import { ProgressService } from '../../../core/services/progress.service';
import { ToastService } from '../../../core/services/toast.service';
import { errorMessage } from '../../../core/utils/error-message';
import { DifficultyBadgeComponent } from '../../../shared/components/difficulty-badge/difficulty-badge.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { MarkdownViewerComponent } from '../../../shared/components/markdown-viewer/markdown-viewer.component';
import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { YoutubePlayerComponent } from '../../../shared/components/youtube-player/youtube-player.component';

@Component({
  selector: 'app-topic-detail',
  standalone: true,
  imports: [RouterLink, IconComponent, MarkdownViewerComponent, YoutubePlayerComponent, DifficultyBadgeComponent, SkeletonComponent, EmptyStateComponent],
  templateUrl: './topic-detail.component.html',
})
export class TopicDetailComponent {
  private content = inject(ContentService);
  private catalog = inject(CatalogService);
  private toast = inject(ToastService);
  private router = inject(Router);
  readonly auth = inject(AuthService);
  readonly progress = inject(ProgressService);
  readonly routes = APP_ROUTES;

  /** Bound from the :slug route param (withComponentInputBinding). */
  readonly slug = input.required<string>();

  readonly topic = signal<TopicWithBlocks | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);

  readonly module = computed(() => { const t = this.topic(); return t ? this.catalog.moduleOf(t) : null; });
  readonly neighbours = computed(() => { const t = this.topic(); this.catalog.orderedTopics(); return t ? this.catalog.neighbours(t.id) : { prev: null, next: null }; });
  readonly completed = computed(() => { const t = this.topic(); this.progress.progress(); return !!t && this.progress.isCompleted(t.id); });
  readonly isDraft = computed(() => { const t = this.topic(); const m = this.module(); return !!t && (!t.is_published || (!!m && !m.is_published)); });

  constructor() {
    effect(() => {
      const slug = this.slug();
      untracked(() => this.load(slug));
    });
  }

  private async load(slug: string) {
    this.loading.set(true);
    this.topic.set(null);
    try {
      const [topic] = await Promise.all([this.content.getTopicBySlug(slug), this.catalog.ensureLoaded(), this.progress.ensureLoaded()]);
      this.topic.set(topic);
      if (topic) {
        this.progress.markViewed(topic.id);
        document.title = `${topic.title} · AI Mastery`;
      }
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load topic' });
    } finally {
      this.loading.set(false);
      window.scrollTo({ top: 0 });
    }
  }

  async toggleComplete() {
    const t = this.topic();
    if (!t || this.saving()) return;
    const next = !this.completed();
    this.saving.set(true);
    try {
      await this.progress.setCompleted(t.id, next);
      if (next) {
        const upNext = this.neighbours().next;
        this.toast.success(upNext ? `Nice! Up next: ${upNext.title}` : 'You finished the last topic 🎉', { title: 'Topic completed' });
      }
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not save progress' });
    } finally {
      this.saving.set(false);
    }
  }

  completeAndNext() {
    const next = this.neighbours().next;
    const go = () => next && this.router.navigate([APP_ROUTES.topics, next.slug]);
    if (this.completed()) { go(); return; }
    this.toggleComplete().then(go);
  }
}
