import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BlockInput, BlockType, TopicBlock } from '../../../core/models';
import { parseYouTubeId } from '../../../core/utils/youtube';
import { IconComponent, IconName } from '../../../shared/components/icon/icon.component';
import { MarkdownViewerComponent } from '../../../shared/components/markdown-viewer/markdown-viewer.component';
import { YoutubePlayerComponent } from '../../../shared/components/youtube-player/youtube-player.component';

export const BLOCK_META: Record<BlockType, { label: string; icon: IconName; hint: string }> = {
  text: { label: 'Text', icon: 'text', hint: 'Markdown: **bold**, ## headings, - lists, ```python code```, | tables |' },
  video: { label: 'Video', icon: 'video', hint: 'Paste any YouTube link (watch, youtu.be, shorts) or a video ID.' },
  notes: { label: 'Quick notes', icon: 'notes', hint: 'Short revision bullets. Markdown supported.' },
};

/** Edits one content block. Keeps a local draft; emits save with the new values. */
@Component({
  selector: 'app-block-editor',
  standalone: true,
  imports: [FormsModule, IconComponent, MarkdownViewerComponent, YoutubePlayerComponent],
  templateUrl: './block-editor.component.html',
})
export class BlockEditorComponent {
  readonly block = input.required<TopicBlock>();
  readonly index = input(0);
  readonly isFirst = input(false);
  readonly isLast = input(false);
  readonly saving = input(false);

  readonly save = output<BlockInput>();
  readonly remove = output<void>();
  readonly move = output<-1 | 1>();

  readonly meta = BLOCK_META;
  readonly title = signal('');
  readonly content = signal('');
  readonly videoInput = signal('');
  readonly preview = signal(false);

  readonly videoId = computed(() => parseYouTubeId(this.videoInput()));

  readonly dirty = computed(() => {
    const b = this.block();
    const content = b.type === 'video' ? (this.videoId() ?? this.videoInput()) : this.content();
    return (this.title() || null) !== (b.title || null) || content !== b.content;
  });

  readonly canSave = computed(() => {
    if (!this.dirty() || this.saving()) return false;
    return this.block().type === 'video' ? !!this.videoId() : this.content().trim().length > 0;
  });

  constructor() {
    // Reset local draft whenever the saved block changes.
    effect(() => {
      const b = this.block();
      untracked(() => {
        this.title.set(b.title ?? '');
        this.content.set(b.content);
        this.videoInput.set(b.type === 'video' && b.content ? `https://youtu.be/${b.content}` : '');
      });
    });
  }

  submit() {
    if (!this.canSave()) return;
    const b = this.block();
    this.save.emit({
      type: b.type,
      title: this.title().trim() || null,
      content: b.type === 'video' ? this.videoId()! : this.content(),
    });
  }

  discard() {
    const b = this.block();
    this.title.set(b.title ?? '');
    this.content.set(b.content);
    this.videoInput.set(b.type === 'video' && b.content ? `https://youtu.be/${b.content}` : '');
  }

  /** Ctrl/Cmd + S saves the block. */
  onKeydown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === 's') {
      e.preventDefault();
      this.submit();
    }
  }
}
