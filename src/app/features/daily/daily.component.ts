import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../core/constants/routes.const';
import { DailyItem, DAILY_ITEM_TYPES, DayView, InterviewQuestion } from '../../core/models';
import { DailyService } from '../../core/services/daily.service';
import { InterviewService } from '../../core/services/interview.service';
import { ToastService } from '../../core/services/toast.service';
import { appendSpoken } from '../../core/services/voice.service';
import { istDate } from '../../core/utils/daily';
import { errorMessage } from '../../core/utils/error-message';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { MarkdownViewerComponent } from '../../shared/components/markdown-viewer/markdown-viewer.component';
import { ProgressBarComponent } from '../../shared/components/progress-bar/progress-bar.component';
import { QuestionCardComponent } from '../../shared/components/question-card/question-card.component';
import { SkeletonComponent } from '../../shared/components/skeleton/skeleton.component';
import { YoutubePlayerComponent } from '../../shared/components/youtube-player/youtube-player.component';
import { VoiceInputComponent } from '../../shared/components/voice-input/voice-input.component';

type Lookups = Awaited<ReturnType<DailyService['lookups']>>;

/** /daily and /daily/:day — the learner's daily task. */
@Component({
  selector: 'app-daily',
  standalone: true,
  imports: [VoiceInputComponent, DatePipe, RouterLink, IconComponent, MarkdownViewerComponent, ProgressBarComponent, QuestionCardComponent,
            YoutubePlayerComponent, EmptyStateComponent, SkeletonComponent],
  templateUrl: './daily.component.html',
})
export class DailyComponent {
  readonly daily = inject(DailyService);
  private interview = inject(InterviewService);
  private toast = inject(ToastService);
  readonly routes = APP_ROUTES;
  readonly typeMeta = Object.fromEntries(DAILY_ITEM_TYPES.map((t) => [t.value, t]));

  /** Optional :day route param (YYYY-MM-DD). */
  readonly day = input<string | undefined>(undefined);

  readonly loading = signal(true);
  readonly lookups = signal<Lookups | null>(null);
  readonly responses = signal<Record<string, string | undefined>>({});
  readonly saving = signal<string | null>(null);

  readonly selected = computed<DayView | null>(() => {
    const d = this.day() ?? istDate();
    return this.daily.views().find((v) => v.day === d) ?? null;
  });
  readonly isTodaySelected = computed(() => !this.day() || this.day() === istDate());
  readonly history = computed(() => this.daily.views().filter((v) => v.day !== this.selected()?.day).slice(0, 30));

  constructor() {
    effect(() => {
      this.day();
      untracked(() => this.load());
    });
    // Answering a daily interview question completes the item in the DB — refresh to show it.
    let first = true;
    effect(() => {
      this.interview.state();
      if (first) { first = false; return; }
      untracked(() => setTimeout(() => this.daily.reload().catch(() => {}), 800));
    });
  }

  private async load() {
    this.loading.set(true);
    try {
      await Promise.all([this.daily.reload(), this.interview.ensureStateLoaded()]);
      const items = this.daily.plans().flatMap((p) => p.items);
      this.lookups.set(await this.daily.lookups(items));
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not load daily tasks' });
    } finally {
      this.loading.set(false);
    }
  }

  planDone(p: { items: DailyItem[] }) {
    return p.items.filter((i) => this.isDone(i)).length;
  }

  isDone(item: DailyItem) {
    return !!this.daily.completionOf(item.id);
  }

  topicOf(item: DailyItem) { return item.ref_id ? this.lookups()?.topics.get(item.ref_id) ?? null : null; }
  questionOf(item: DailyItem): InterviewQuestion | null { return item.ref_id ? this.lookups()?.questions.get(item.ref_id) ?? null : null; }
  testOf(item: DailyItem) { return item.ref_id ? this.lookups()?.tests.get(item.ref_id) ?? null : null; }

  setResponse(id: string, v: string) {
    this.responses.update((r) => ({ ...r, [id]: v }));
  }

  speakResponse(id: string, text: string) {
    this.setResponse(id, appendSpoken(this.responses()[id] ?? '', text));
  }

  async markDone(item: DailyItem) {
    this.saving.set(item.id);
    try {
      await this.daily.completeItem(item.id, this.responses()[item.id] ?? null);
      const v = this.selected();
      if (v && v.done === v.total) this.toast.success(v.isToday ? 'Today\'s task complete — keep the streak going! 🔥' : 'Day completed', { title: 'All done' });
      else this.toast.success('Marked done', { duration: 2000 });
    } catch (err) {
      this.toast.error(errorMessage(err), { title: 'Could not mark done' });
    } finally {
      this.saving.set(null);
    }
  }

  statusLabel(v: DayView) {
    return { done: 'Done', late: 'Done late', in_progress: 'In progress', missed: 'Missed', today: 'To do' }[v.status];
  }
  statusTone(v: DayView) {
    return {
      done: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      late: 'bg-secondary/10 text-secondary-700 dark:text-secondary-400',
      in_progress: 'bg-primary/10 text-primary-600 dark:text-primary-300',
      missed: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
      today: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    }[v.status];
  }
}
