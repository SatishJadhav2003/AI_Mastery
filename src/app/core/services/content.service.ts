import { inject, Injectable } from '@angular/core';
import {
  BlockInput, ModuleInput, ModuleWithTopics, Topic, TopicBlock, TopicInput, TopicWithBlocks, Module,
} from '../models';
import { SupabaseService } from './supabase.service';

const TOPIC_FIELDS = 'id, module_id, slug, title, description, difficulty, est_minutes, sort_order, is_published, created_at, updated_at';

/**
 * Reads and writes modules / topics / blocks.
 * RLS decides visibility: users only get published rows, admins get everything.
 * All methods throw on error — callers show a toast.
 */
@Injectable({ providedIn: 'root' })
export class ContentService {
  private db = inject(SupabaseService).client;

  // ---------------- Reads ----------------

  /** Modules with their topics, both sorted. */
  async getModulesWithTopics(): Promise<ModuleWithTopics[]> {
    const { data, error } = await this.db
      .from('modules')
      .select(`*, topics(${TOPIC_FIELDS})`)
      .order('sort_order')
      .order('created_at')
      .order('sort_order', { referencedTable: 'topics' });
    if (error) throw error;
    return (data ?? []) as ModuleWithTopics[];
  }

  async getTopicBySlug(slug: string): Promise<TopicWithBlocks | null> {
    const { data, error } = await this.db
      .from('topics')
      .select(`${TOPIC_FIELDS}, blocks:topic_blocks(*)`)
      .eq('slug', slug)
      .order('sort_order', { referencedTable: 'topic_blocks' })
      .maybeSingle();
    if (error) throw error;
    return data as TopicWithBlocks | null;
  }

  async getTopicById(id: string): Promise<TopicWithBlocks | null> {
    const { data, error } = await this.db
      .from('topics')
      .select(`${TOPIC_FIELDS}, blocks:topic_blocks(*)`)
      .eq('id', id)
      .order('sort_order', { referencedTable: 'topic_blocks' })
      .maybeSingle();
    if (error) throw error;
    return data as TopicWithBlocks | null;
  }

  async isSlugTaken(slug: string, exceptTopicId?: string): Promise<boolean> {
    let q = this.db.from('topics').select('id', { count: 'exact', head: true }).eq('slug', slug);
    if (exceptTopicId) q = q.neq('id', exceptTopicId);
    const { count, error } = await q;
    if (error) throw error;
    return (count ?? 0) > 0;
  }

  // ---------------- Modules (admin) ----------------

  async createModule(input: ModuleInput, sortOrder: number): Promise<Module> {
    const { data, error } = await this.db.from('modules').insert({ ...input, sort_order: sortOrder }).select().single();
    if (error) throw error;
    return data as Module;
  }

  async updateModule(id: string, patch: Partial<ModuleInput>): Promise<void> {
    const { error } = await this.db.from('modules').update(patch).eq('id', id);
    if (error) throw error;
  }

  async deleteModule(id: string): Promise<void> {
    const { error } = await this.db.from('modules').delete().eq('id', id);
    if (error) throw error;
  }

  // ---------------- Topics (admin) ----------------

  async createTopic(input: TopicInput, sortOrder: number): Promise<Topic> {
    const { data, error } = await this.db.from('topics').insert({ ...input, sort_order: sortOrder }).select(TOPIC_FIELDS).single();
    if (error) throw error;
    return data as Topic;
  }

  async updateTopic(id: string, patch: Partial<TopicInput & { sort_order: number }>): Promise<void> {
    const { error } = await this.db.from('topics').update(patch).eq('id', id);
    if (error) throw error;
  }

  async deleteTopic(id: string): Promise<void> {
    const { error } = await this.db.from('topics').delete().eq('id', id);
    if (error) throw error;
  }

  // ---------------- Blocks (admin) ----------------

  async createBlock(topicId: string, input: BlockInput, sortOrder: number): Promise<TopicBlock> {
    const { data, error } = await this.db
      .from('topic_blocks')
      .insert({ ...input, topic_id: topicId, sort_order: sortOrder })
      .select()
      .single();
    if (error) throw error;
    return data as TopicBlock;
  }

  async updateBlock(id: string, patch: Partial<BlockInput>): Promise<void> {
    const { error } = await this.db.from('topic_blocks').update(patch).eq('id', id);
    if (error) throw error;
  }

  async deleteBlock(id: string): Promise<void> {
    const { error } = await this.db.from('topic_blocks').delete().eq('id', id);
    if (error) throw error;
  }

  // ---------------- Ordering ----------------

  /** Persist a new order: ids[i] gets sort_order i + 1. */
  async reorder(table: 'modules' | 'topics' | 'topic_blocks', ids: string[]): Promise<void> {
    const results = await Promise.all(
      ids.map((id, i) => this.db.from(table).update({ sort_order: i + 1 }).eq('id', id)),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) throw failed.error;
  }
}
