import { supabase } from '@/lib/supabase';
import { sanitizeSectionsForSave } from '@/services/sectionReducer';
import type {
  Diet,
  Profile,
  RecipeDetail,
  RecipeMedia,
  RecipeRevision,
  RecipeSection,
  RecipeSummary,
  SaveRecipeInput,
  SectionKind,
  Tag,
} from '@/types/domain';

export class VersionConflictError extends Error {
  constructor(message = 'Someone else updated this recipe. Review the latest changes before saving.') {
    super(message);
    this.name = 'VersionConflictError';
  }
}

interface RawRecipeRow {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  diet: Diet;
  servings: number | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  is_private: boolean;
  edit_locked: boolean;
  copied_from_id: string | null;
  copied_from_author: string | null;
  cover_media_id: string | null;
  version: number;
  last_edited_by: string | null;
  created_at: string;
  updated_at: string;
}

function extractSectionText(sections: Array<{ title: string; items: unknown[] }>): string {
  const parts: string[] = [];
  for (const s of sections) {
    parts.push(s.title);
    for (const item of s.items ?? []) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        if (typeof rec.name === 'string') parts.push(rec.name);
        if (typeof rec.note === 'string') parts.push(rec.note);
        if (typeof rec.text === 'string') parts.push(rec.text);
      }
    }
  }
  return parts.join(' ');
}

export async function fetchAllVisibleRecipes(
  currentUserId: string,
): Promise<RecipeSummary[]> {
  const { data: recipeRows, error } = await supabase
    .from('recipes')
    .select(
      'id, owner_id, title, description, diet, servings, prep_minutes, cook_minutes, is_private, edit_locked, copied_from_id, copied_from_author, cover_media_id, version, last_edited_by, created_at, updated_at',
    )
    .order('updated_at', { ascending: false });

  if (error) throw new Error(error.message);
  const rows = (recipeRows ?? []) as RawRecipeRow[];
  if (rows.length === 0) return [];

  const recipeIds = rows.map((r) => r.id);
  const userIds = Array.from(
    new Set(
      rows.flatMap((r) =>
        r.last_edited_by ? [r.owner_id, r.last_edited_by] : [r.owner_id],
      ),
    ),
  );

  const [profilesRes, rtRes, sectionsRes, groupsRes, membersRes, hiddenRes, picksRes, shareTagsRes] =
    await Promise.all([
      supabase.from('profiles').select('id, display_name, avatar_url').in('id', userIds),
      supabase.from('recipe_tags').select('recipe_id, tag_id').in('recipe_id', recipeIds),
      supabase.from('recipe_sections').select('recipe_id, title, items').in('recipe_id', recipeIds),
      supabase.from('groups').select('id, name, owner_id, diet_limit, contributions'),
      supabase.from('group_members').select('group_id, user_id, share_mode, allow_edit'),
      supabase.from('group_hidden_recipes').select('group_id, recipe_id'),
      supabase.from('group_recipe_picks').select('group_id, recipe_id'),
      supabase.from('member_share_tags').select('group_id, user_id, tag_id'),
    ]);

  const profileMap = new Map<string, Profile>();
  for (const p of (profilesRes.data ?? []) as Profile[]) {
    profileMap.set(p.id, p);
  }

  const tagIds = Array.from(
    new Set((rtRes.data ?? []).map((x) => x.tag_id as string)),
  );
  const tagMap = new Map<string, Tag>();
  if (tagIds.length > 0) {
    const { data: tagRows } = await supabase
      .from('tags')
      .select('id, owner_id, name, color, emoji, is_default')
      .in('id', tagIds);
    for (const t of (tagRows ?? []) as Tag[]) {
      tagMap.set(t.id, t);
    }
  }

  const recipeTagsMap = new Map<string, Tag[]>();
  const recipeTagIdsMap = new Map<string, Set<string>>();
  for (const link of rtRes.data ?? []) {
    const rid = link.recipe_id as string;
    const tid = link.tag_id as string;
    const tag = tagMap.get(tid);
    if (tag) {
      const list = recipeTagsMap.get(rid) ?? [];
      list.push(tag);
      recipeTagsMap.set(rid, list);
    }
    const set = recipeTagIdsMap.get(rid) ?? new Set<string>();
    set.add(tid);
    recipeTagIdsMap.set(rid, set);
  }

  const sectionsByRecipe = new Map<string, Array<{ title: string; items: unknown[] }>>();
  for (const s of sectionsRes.data ?? []) {
    const rid = s.recipe_id as string;
    const list = sectionsByRecipe.get(rid) ?? [];
    list.push({ title: s.title as string, items: (s.items as unknown[]) ?? [] });
    sectionsByRecipe.set(rid, list);
  }

  const groups = groupsRes.data ?? [];
  const members = membersRes.data ?? [];
  const hiddenSet = new Set(
    (hiddenRes.data ?? []).map((h) => `${h.group_id}:${h.recipe_id}`),
  );
  const pickSet = new Set(
    (picksRes.data ?? []).map((p) => `${p.group_id}:${p.recipe_id}`),
  );
  const shareTagMap = new Map<string, Set<string>>();
  for (const st of shareTagsRes.data ?? []) {
    const key = `${st.group_id}:${st.user_id}`;
    const set = shareTagMap.get(key) ?? new Set<string>();
    set.add(st.tag_id as string);
    shareTagMap.set(key, set);
  }

  const memberByGroupAndUser = new Map<
    string,
    { share_mode: string; allow_edit: boolean }
  >();
  for (const m of members) {
    memberByGroupAndUser.set(`${m.group_id}:${m.user_id}`, {
      share_mode: m.share_mode as string,
      allow_edit: Boolean(m.allow_edit),
    });
  }

  return rows.map((r) => {
    const tagSet = recipeTagIdsMap.get(r.id) ?? new Set<string>();
    const groupIds: string[] = [];
    const groupNames: string[] = [];
    let canEdit = r.owner_id === currentUserId;

    if (!r.is_private) {
      for (const g of groups) {
        const gid = g.id as string;
        const me = memberByGroupAndUser.get(`${gid}:${currentUserId}`);
        const author = memberByGroupAndUser.get(`${gid}:${r.owner_id}`);
        if (!me || !author) continue;
        if (g.contributions === 'owner_only' && r.owner_id !== g.owner_id) continue;
        if (g.diet_limit === 'veg' && r.diet !== 'veg') continue;
        if (g.diet_limit === 'veg_egg' && r.diet === 'non_veg') continue;
        if (hiddenSet.has(`${gid}:${r.id}`)) continue;
        if (author.share_mode === 'none') continue;

        const authorTagSet = shareTagMap.get(`${gid}:${r.owner_id}`) ?? new Set<string>();
        const sharedViaTags =
          author.share_mode === 'tags' &&
          [...tagSet].some((tid) => authorTagSet.has(tid));
        const sharedViaPick = pickSet.has(`${gid}:${r.id}`);
        if (author.share_mode !== 'all' && !sharedViaPick && !sharedViaTags) continue;

        groupIds.push(gid);
        groupNames.push(g.name as string);
        if (author.allow_edit && !r.edit_locked) {
          canEdit = true;
        }
      }
    }

    return {
      ...r,
      owner_name: profileMap.get(r.owner_id)?.display_name || 'Family Member',
      last_edited_by_name: r.last_edited_by
        ? profileMap.get(r.last_edited_by)?.display_name || null
        : null,
      tags: recipeTagsMap.get(r.id) ?? [],
      section_text: extractSectionText(sectionsByRecipe.get(r.id) ?? []),
      group_ids: groupIds,
      group_names: groupNames,
      can_edit: canEdit,
    };
  });
}

export async function fetchRecipeDetail(
  recipeId: string,
  currentUserId: string,
): Promise<RecipeDetail> {
  const { data: row, error } = await supabase
    .from('recipes')
    .select(
      'id, owner_id, title, description, diet, servings, prep_minutes, cook_minutes, is_private, edit_locked, copied_from_id, copied_from_author, cover_media_id, version, last_edited_by, created_at, updated_at',
    )
    .eq('id', recipeId)
    .single();
  if (error || !row) throw new Error(error?.message || 'Recipe not found.');

  const r = row as RawRecipeRow;
  const userIds = Array.from(
    new Set(r.last_edited_by ? [r.owner_id, r.last_edited_by] : [r.owner_id]),
  );

  const [profilesRes, sectionsRes, mediaRes, rtRes, canEditRes] = await Promise.all([
    supabase.from('profiles').select('id, display_name, avatar_url').in('id', userIds),
    supabase
      .from('recipe_sections')
      .select('id, kind, title, position, items')
      .eq('recipe_id', recipeId)
      .order('position', { ascending: true }),
    supabase
      .from('recipe_media')
      .select('id, recipe_id, uploaded_by, type, object_key, thumb_key, status, width, height, duration_sec, size_bytes, position, created_at')
      .eq('recipe_id', recipeId)
      .order('position', { ascending: true }),
    supabase.from('recipe_tags').select('tag_id').eq('recipe_id', recipeId),
    supabase.rpc('can_edit_recipe_id', { p_recipe_id: recipeId }),
  ]);

  const profileMap = new Map<string, Profile>();
  for (const p of (profilesRes.data ?? []) as Profile[]) {
    profileMap.set(p.id, p);
  }

  const tagIds = (rtRes.data ?? []).map((x) => x.tag_id as string);
  let tags: Tag[] = [];
  if (tagIds.length > 0) {
    const { data: tagRows } = await supabase
      .from('tags')
      .select('id, owner_id, name, color, emoji, is_default')
      .in('id', tagIds);
    tags = (tagRows ?? []) as Tag[];
  }

  const sections: RecipeSection[] = (sectionsRes.data ?? []).map((s) => ({
    id: s.id as string,
    kind: s.kind as SectionKind,
    title: s.title as string,
    position: s.position as number,
    items: (s.items as RecipeSection['items']) ?? [],
  }));

  return {
    ...r,
    owner_name: profileMap.get(r.owner_id)?.display_name || 'Family Member',
    last_edited_by_name: r.last_edited_by
      ? profileMap.get(r.last_edited_by)?.display_name || null
      : null,
    tags,
    section_text: extractSectionText(sections),
    group_ids: [],
    group_names: [],
    can_edit: r.owner_id === currentUserId || Boolean(canEditRes.data),
    sections,
    media: (mediaRes.data ?? []) as RecipeMedia[],
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveRecipe(
  input: SaveRecipeInput,
  options: {
    isOwner: boolean;
    expectedVersion?: number | null;
  },
): Promise<{ id: string; version: number; updated_at: string }> {
  const cleanedSections = sanitizeSectionsForSave(input.sections).map((s) => ({
    ...s,
    id: UUID_RE.test(s.id) ? s.id : undefined,
  }));

  const payload: Record<string, unknown> = {
    title: input.title.trim(),
    description: input.description,
    servings: input.servings,
    prep_minutes: input.prep_minutes,
    cook_minutes: input.cook_minutes,
    sections: cleanedSections,
  };
  if (input.id) {
    payload.id = input.id;
  }
  if (options.isOwner) {
    payload.diet = input.diet;
    payload.is_private = input.is_private;
    payload.edit_locked = input.edit_locked;
    payload.tag_ids = input.tag_ids;
  }

  const { data, error } = await supabase.rpc('save_recipe', {
    p_payload: payload,
    p_expected_version: options.expectedVersion ?? null,
  });

  if (error) {
    if (error.code === '40001' || error.message.includes('VERSION_CONFLICT')) {
      throw new VersionConflictError();
    }
    throw new Error(error.message);
  }
  return data as { id: string; version: number; updated_at: string };
}

export async function deleteRecipe(recipeId: string): Promise<void> {
  const { error } = await supabase.from('recipes').delete().eq('id', recipeId);
  if (error) throw new Error(error.message);
}

export async function deleteRecipes(recipeIds: string[]): Promise<void> {
  if (recipeIds.length === 0) return;
  const { error } = await supabase.from('recipes').delete().in('id', recipeIds);
  if (error) throw new Error(error.message);
}

export async function copyRecipe(recipeId: string): Promise<string> {
  const { data, error } = await supabase.rpc('copy_recipe', {
    p_recipe_id: recipeId,
  });
  if (error || !data) throw new Error(error?.message || 'Could not save a copy.');
  return data as string;
}

export async function fetchRecipeRevisions(
  recipeId: string,
): Promise<RecipeRevision[]> {
  const { data, error } = await supabase
    .from('recipe_revisions')
    .select('id, recipe_id, version, edited_by, snapshot, created_at')
    .eq('recipe_id', recipeId)
    .order('version', { ascending: false });
  if (error) throw new Error(error.message);

  const rows = data ?? [];
  const editorIds = Array.from(
    new Set(rows.map((r) => r.edited_by).filter((x): x is string => Boolean(x))),
  );
  const nameMap = new Map<string, string>();
  if (editorIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, display_name')
      .in('id', editorIds);
    for (const p of profiles ?? []) {
      nameMap.set(p.id as string, (p.display_name as string) || 'Family Member');
    }
  }

  return rows.map((r) => ({
    id: r.id as string,
    recipe_id: r.recipe_id as string,
    version: r.version as number,
    edited_by: (r.edited_by as string) ?? null,
    edited_by_name: r.edited_by ? nameMap.get(r.edited_by as string) ?? null : null,
    snapshot: r.snapshot as RecipeRevision['snapshot'],
    created_at: r.created_at as string,
  }));
}

export async function restoreRevision(revisionId: string): Promise<{
  id: string;
  version: number;
  updated_at: string;
  restored_from_version: number;
}> {
  const { data, error } = await supabase.rpc('restore_revision', {
    p_revision_id: revisionId,
  });
  if (error || !data) throw new Error(error?.message || 'Could not restore revision.');
  return data as {
    id: string;
    version: number;
    updated_at: string;
    restored_from_version: number;
  };
}
