import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';
import { VoiceService } from '../../../core/services/voice.service';
import { errorMessage } from '../../../core/utils/error-message';
import { IconComponent } from '../icon/icon.component';

const MAX_SECONDS = 180;

/**
 * Mic button: records the learner speaking, sends it to Grok speech-to-text and emits the text.
 * The parent appends the text to its answer box; the learner can still edit it.
 */
@Component({
  selector: 'app-voice-input',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (voice.supported) {
      <div class="flex flex-wrap items-center gap-2">
        @switch (state()) {
          @case ('recording') {
            <button type="button" (click)="stop()"
                    class="btn border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
              <span class="relative flex h-2.5 w-2.5">
                <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75"></span>
                <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500"></span>
              </span>
              Stop · {{ clock() }}
            </button>
            <button type="button" class="btn-ghost text-sm" (click)="cancel()">Cancel</button>
          }
          @case ('transcribing') {
            <button type="button" class="btn-ghost border border-slate-200 dark:border-surface-dark-border" disabled>
              <span class="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent"></span>
              Turning speech into text…
            </button>
          }
          @default {
            <button type="button" (click)="start()" [disabled]="disabled()"
                    class="btn-ghost border border-slate-200 text-primary-600 dark:border-surface-dark-border dark:text-primary-400">
              <app-icon name="mic" [size]="16" /> {{ label() }}
            </button>
          }
        }
        @if (state() === 'recording') {
          <span class="text-xs text-slate-500 dark:text-slate-400">Speak your answer — up to 3 min</span>
        }
      </div>
    }
  `,
})
export class VoiceInputComponent {
  protected readonly voice = inject(VoiceService);
  private readonly toast = inject(ToastService);

  /** Button text when idle. */
  readonly label = input('Speak answer');
  readonly disabled = input(false);
  /** Emits the transcribed text. */
  readonly transcribed = output<string>();

  readonly state = signal<'idle' | 'recording' | 'transcribing'>('idle');
  private readonly seconds = signal(0);
  readonly clock = computed(() => {
    const s = this.seconds();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  private recorder?: MediaRecorder;
  private stream?: MediaStream;
  private chunks: Blob[] = [];
  private timer?: ReturnType<typeof setInterval>;
  private cancelled = false;
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => { this.destroyed = true; this.cancelled = true; this.cleanup(); });
  }

  async start() {
    if (this.state() !== 'idle') return;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      const denied = (err as DOMException)?.name === 'NotAllowedError';
      this.toast.error(denied
        ? 'Microphone access is blocked. Allow the mic for this site in your browser settings and try again.'
        : 'No microphone found on this device.');
      return;
    }
    const mimeType = this.voice.pickMimeType();
    this.recorder = new MediaRecorder(this.stream, mimeType ? { mimeType, audioBitsPerSecond: 32000 } : undefined);
    this.chunks = [];
    this.cancelled = false;
    this.recorder.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    this.recorder.onstop = () => this.finish();
    this.recorder.start(1000);
    this.seconds.set(0);
    this.timer = setInterval(() => {
      this.seconds.update((s) => s + 1);
      if (this.seconds() >= MAX_SECONDS) this.stop();
    }, 1000);
    this.state.set('recording');
  }

  stop() {
    if (this.recorder?.state === 'recording') this.recorder.stop();
  }

  cancel() {
    this.cancelled = true;
    this.stop();
  }

  private async finish() {
    const type = this.recorder?.mimeType || this.chunks[0]?.type || 'audio/webm';
    const blob = new Blob(this.chunks, { type });
    const tooShort = this.seconds() < 1;
    this.cleanup();
    if (this.cancelled) { this.state.set('idle'); return; }
    if (tooShort) {
      this.state.set('idle');
      this.toast.info('That was too short — hold on a moment longer.');
      return;
    }
    this.state.set('transcribing');
    try {
      const text = await this.voice.transcribe(blob);
      if (this.destroyed) return;
      if (text) this.transcribed.emit(text);
      else this.toast.warning("Couldn't hear any words. Please try again closer to the mic.");
    } catch (err) {
      if (!this.destroyed) this.toast.error(errorMessage(err));
    } finally {
      this.state.set('idle');
    }
  }

  private cleanup() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    if (this.recorder?.state === 'recording') { this.cancelled = true; this.recorder.stop(); }
  }
}
