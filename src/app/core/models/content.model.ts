export type Difficulty = 'beginner' | 'intermediate' | 'advanced';
export type BlockType = 'text' | 'video' | 'notes';

export const DIFFICULTIES: Difficulty[] = ['beginner', 'intermediate', 'advanced'];

export interface Module {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface Topic {
  id: string;
  module_id: string;
  slug: string;
  title: string;
  description: string | null;
  difficulty: Difficulty;
  est_minutes: number;
  sort_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface TopicBlock {
  id: string;
  topic_id: string;
  type: BlockType;
  title: string | null;
  /** Markdown for text/notes, YouTube video ID for video. */
  content: string;
  sort_order: number;
}

export interface ModuleWithTopics extends Module {
  topics: Topic[];
}

export interface TopicWithBlocks extends Topic {
  blocks: TopicBlock[];
}

export interface TopicProgress {
  topic_id: string;
  completed_at: string | null;
  last_viewed_at: string;
}

export type ModuleInput = Pick<Module, 'title' | 'description' | 'is_published'>;
export type TopicInput = Pick<Topic, 'module_id' | 'slug' | 'title' | 'description' | 'difficulty' | 'est_minutes' | 'is_published'>;
export type BlockInput = Pick<TopicBlock, 'type' | 'title' | 'content'>;
