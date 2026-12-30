import { normalizeHexColor } from '@/lib/colorUtils';
import { supabase } from '@/lib/supabase';
import type { Tag } from '@/types/domain';

const TAG_SELECT = 'id, owner_id, name, color, emoji, is_default';

export async function fetchMyTags(userId: string): Promise<Tag[]> {
  const { data, error } = await supabase
    .from('tags')
    .select(TAG_SELECT)
    .eq('owner_id', userId)
    .order('is_default', { ascending: false })
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Tag[];
}

export async function fetchTagUsageCounts(userId: string): Promise<Record<string, number>> {
  const { data: tags } = await supabase
    .from('tags')
    .select('id')
    .eq('owner_id', userId);
  const tagIds = (tags ?? []).map((t) => t.id as string);
  if (tagIds.length === 0) return {};

  const { data: links, error } = await supabase
    .from('recipe_tags')
    .select('tag_id')
    .in('tag_id', tagIds);
  if (error) throw new Error(error.message);

  const counts: Record<string, number> = {};
  for (const row of links ?? []) {
    const tid = row.tag_id as string;
    counts[tid] = (counts[tid] ?? 0) + 1;
  }
  return counts;
}

export async function createTag(
  userId: string,
  name: string,
  color: string,
  emoji?: string | null,
): Promise<Tag> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Category name is required.');
  const cleanColor = normalizeHexColor(color);
  const cleanEmoji = emoji?.trim() ? emoji.trim() : null;

  const { data, error } = await supabase
    .from('tags')
    .insert({
      owner_id: userId,
      name: trimmed,
      color: cleanColor,
      emoji: cleanEmoji,
      is_default: false,
    })
    .select(TAG_SELECT)
    .single();
  if (error || !data) {
    if (error?.code === '23505') {
      throw new Error(`You already have a category named "${trimmed}".`);
    }
    throw new Error(error?.message || 'Could not create category.');
  }
  return data as Tag;
}

export async function updateTag(
  tagId: string,
  patch: { name?: string; color?: string; emoji?: string | null },
): Promise<Tag> {
  const updateBody: Record<string, string | null> = {};
  if (patch.name !== undefined) {
    const trimmed = patch.name.trim();
    if (!trimmed) throw new Error('Category name cannot be empty.');
    updateBody.name = trimmed;
  }
  if (patch.color !== undefined) {
    updateBody.color = normalizeHexColor(patch.color);
  }
  if (patch.emoji !== undefined) {
    updateBody.emoji = patch.emoji?.trim() ? patch.emoji.trim() : null;
  }

  const { data, error } = await supabase
    .from('tags')
    .update(updateBody)
    .eq('id', tagId)
    .select(TAG_SELECT)
    .single();
  if (error || !data) {
    if (error?.code === '23505') {
      throw new Error('Another category with that name already exists.');
    }
    throw new Error(error?.message || 'Could not update category.');
  }
  return data as Tag;
}

export async function deleteTag(tagId: string): Promise<void> {
  const { error } = await supabase.from('tags').delete().eq('id', tagId);
  if (error) throw new Error(error.message);
}
