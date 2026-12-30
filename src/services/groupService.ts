import { supabase } from '@/lib/supabase';
import type {
  ContributionMode,
  DietLimit,
  GroupDetail,
  GroupMemberInfo,
  GroupSummary,
  InvitePreview,
  Profile,
  ShareMode,
} from '@/types/domain';

export async function fetchMyGroups(currentUserId: string): Promise<GroupSummary[]> {
  const { data: groups, error } = await supabase
    .from('groups')
    .select('id, owner_id, name, diet_limit, contributions, created_at')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  if (!groups || groups.length === 0) return [];

  const groupIds = groups.map((g) => g.id as string);
  const ownerIds = Array.from(new Set(groups.map((g) => g.owner_id as string)));

  const [membersRes, profilesRes] = await Promise.all([
    supabase
      .from('group_members')
      .select('group_id, user_id, role, share_mode, allow_edit')
      .in('group_id', groupIds),
    supabase.from('profiles').select('id, display_name').in('id', ownerIds),
  ]);

  const ownerMap = new Map<string, string>();
  for (const p of profilesRes.data ?? []) {
    ownerMap.set(p.id as string, (p.display_name as string) || 'Family Member');
  }

  const membersByGroup = new Map<
    string,
    Array<{ user_id: string; role: 'owner' | 'member'; share_mode: ShareMode; allow_edit: boolean }>
  >();
  for (const m of membersRes.data ?? []) {
    const gid = m.group_id as string;
    const list = membersByGroup.get(gid) ?? [];
    list.push({
      user_id: m.user_id as string,
      role: m.role as 'owner' | 'member',
      share_mode: m.share_mode as ShareMode,
      allow_edit: Boolean(m.allow_edit),
    });
    membersByGroup.set(gid, list);
  }

  return groups.map((g) => {
    const gid = g.id as string;
    const members = membersByGroup.get(gid) ?? [];
    const me = members.find((m) => m.user_id === currentUserId);
    return {
      id: gid,
      owner_id: g.owner_id as string,
      owner_name: ownerMap.get(g.owner_id as string) || 'Family Member',
      name: g.name as string,
      diet_limit: g.diet_limit as DietLimit,
      contributions: g.contributions as ContributionMode,
      member_count: members.length,
      my_role: me?.role ?? (g.owner_id === currentUserId ? 'owner' : 'member'),
      my_share_mode: me?.share_mode ?? 'manual',
      my_allow_edit: me?.allow_edit ?? false,
      created_at: g.created_at as string,
    };
  });
}

export async function fetchGroupDetail(
  groupId: string,
  currentUserId: string,
): Promise<GroupDetail> {
  const { data: g, error } = await supabase
    .from('groups')
    .select('id, owner_id, name, diet_limit, contributions, created_at')
    .eq('id', groupId)
    .single();
  if (error || !g) throw new Error(error?.message || 'Group not found.');

  const [membersRes, shareTagsRes, hiddenRes, picksRes] = await Promise.all([
    supabase
      .from('group_members')
      .select('group_id, user_id, role, share_mode, allow_edit, joined_at')
      .eq('group_id', groupId)
      .order('joined_at', { ascending: true }),
    supabase
      .from('member_share_tags')
      .select('user_id, tag_id')
      .eq('group_id', groupId),
    supabase
      .from('group_hidden_recipes')
      .select('recipe_id')
      .eq('group_id', groupId),
    supabase
      .from('group_recipe_picks')
      .select('recipe_id, picked_by')
      .eq('group_id', groupId)
      .eq('picked_by', currentUserId),
  ]);

  const rawMembers = membersRes.data ?? [];
  const memberIds = rawMembers.map((m) => m.user_id as string);
  const profileMap = new Map<string, Profile>();
  if (memberIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, display_name, avatar_url')
      .in('id', memberIds);
    for (const p of (profiles ?? []) as Profile[]) {
      profileMap.set(p.id, p);
    }
  }

  const shareTagsByUser = new Map<string, string[]>();
  for (const st of shareTagsRes.data ?? []) {
    const uid = st.user_id as string;
    const list = shareTagsByUser.get(uid) ?? [];
    list.push(st.tag_id as string);
    shareTagsByUser.set(uid, list);
  }

  const members: GroupMemberInfo[] = rawMembers.map((m) => {
    const uid = m.user_id as string;
    const profile = profileMap.get(uid);
    return {
      group_id: groupId,
      user_id: uid,
      display_name: profile?.display_name || 'Family Member',
      avatar_url: profile?.avatar_url ?? null,
      role: m.role as 'owner' | 'member',
      share_mode: m.share_mode as ShareMode,
      allow_edit: Boolean(m.allow_edit),
      joined_at: m.joined_at as string,
      share_tag_ids: shareTagsByUser.get(uid) ?? [],
    };
  });

  const isOwner = g.owner_id === currentUserId;
  const hiddenRecipesRes = isOwner
    ? await supabase.rpc('list_hidden_group_recipes', { p_group_id: groupId })
    : { data: [] };

  const me = members.find((m) => m.user_id === currentUserId);
  return {
    id: groupId,
    owner_id: g.owner_id as string,
    owner_name: profileMap.get(g.owner_id as string)?.display_name || 'Family Member',
    name: g.name as string,
    diet_limit: g.diet_limit as DietLimit,
    contributions: g.contributions as ContributionMode,
    member_count: members.length,
    my_role: me?.role ?? (isOwner ? 'owner' : 'member'),
    my_share_mode: me?.share_mode ?? 'manual',
    my_allow_edit: me?.allow_edit ?? false,
    created_at: g.created_at as string,
    members,
    my_share_tag_ids: shareTagsByUser.get(currentUserId) ?? [],
    hidden_recipe_ids: (hiddenRes.data ?? []).map((h) => h.recipe_id as string),
    hidden_recipes: ((hiddenRecipesRes.data ?? []) as Array<{
      recipe_id: string;
      title: string;
      owner_name: string;
    }>).map((h) => ({
      recipe_id: h.recipe_id,
      title: h.title,
      owner_name: h.owner_name,
    })),
    my_picked_recipe_ids: (picksRes.data ?? []).map((p) => p.recipe_id as string),
  };
}

export async function createGroup(
  name: string,
  dietLimit: DietLimit,
  contributions: ContributionMode,
): Promise<string> {
  const { data, error } = await supabase.rpc('create_group', {
    p_name: name.trim(),
    p_diet_limit: dietLimit,
    p_contributions: contributions,
  });
  if (error || !data) throw new Error(error?.message || 'Could not create group.');
  return data as string;
}

export async function updateGroupSettings(
  groupId: string,
  patch: { name?: string; diet_limit?: DietLimit; contributions?: ContributionMode },
): Promise<void> {
  const { error } = await supabase
    .from('groups')
    .update(patch)
    .eq('id', groupId);
  if (error) throw new Error(error.message);
}

export async function deleteGroup(groupId: string): Promise<void> {
  const { error } = await supabase.from('groups').delete().eq('id', groupId);
  if (error) throw new Error(error.message);
}

export async function deleteGroups(groupIds: string[]): Promise<void> {
  if (groupIds.length === 0) return;
  const { error } = await supabase.from('groups').delete().in('id', groupIds);
  if (error) throw new Error(error.message);
}

export async function createInvite(
  groupId: string,
  expiresDays = 7,
  maxUses: number | null = null,
): Promise<{ id: string; code: string; expires_at: string; max_uses: number | null }> {
  const { data, error } = await supabase.rpc('create_invite', {
    p_group_id: groupId,
    p_expires_days: expiresDays,
    p_max_uses: maxUses,
  });
  if (error || !data) throw new Error(error?.message || 'Could not create invite.');
  return data as { id: string; code: string; expires_at: string; max_uses: number | null };
}

export async function previewInvite(code: string): Promise<InvitePreview> {
  const { data, error } = await supabase.rpc('preview_invite', {
    p_code: code.trim().toUpperCase(),
  });
  if (error || !data) throw new Error(error?.message || 'Invalid invite code.');
  return data as InvitePreview;
}

export async function redeemInvite(
  code: string,
  shareMode: ShareMode,
  tagIds: string[],
  allowEdit: boolean,
): Promise<string> {
  const { data, error } = await supabase.rpc('redeem_invite', {
    p_code: code.trim().toUpperCase(),
    p_share_mode: shareMode,
    p_tag_ids: tagIds,
    p_allow_edit: allowEdit,
  });
  if (error || !data) throw new Error(error?.message || 'Could not join group.');
  return data as string;
}

export async function setMemberSharing(
  groupId: string,
  shareMode: ShareMode,
  tagIds: string[],
  allowEdit: boolean,
): Promise<void> {
  const { error } = await supabase.rpc('set_member_sharing', {
    p_group_id: groupId,
    p_share_mode: shareMode,
    p_tag_ids: tagIds,
    p_allow_edit: allowEdit,
  });
  if (error) throw new Error(error.message);
}

export async function countMySharedRecipes(
  groupId: string,
  shareMode?: ShareMode,
  tagIds?: string[],
): Promise<number> {
  const { data, error } = await supabase.rpc('count_my_shared_recipes', {
    p_group_id: groupId,
    p_share_mode: shareMode ?? null,
    p_tag_ids: tagIds ?? null,
  });
  if (error) return 0;
  return Number(data ?? 0);
}

export async function setRecipeGroupPick(
  groupId: string,
  recipeId: string,
  userId: string,
  picked: boolean,
): Promise<void> {
  if (picked) {
    const { error } = await supabase
      .from('group_recipe_picks')
      .upsert({ group_id: groupId, recipe_id: recipeId, picked_by: userId });
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from('group_recipe_picks')
      .delete()
      .eq('group_id', groupId)
      .eq('recipe_id', recipeId);
    if (error) throw new Error(error.message);
  }
}

export async function setRecipeHiddenInGroup(
  groupId: string,
  recipeId: string,
  userId: string,
  hidden: boolean,
): Promise<void> {
  if (hidden) {
    const { error } = await supabase
      .from('group_hidden_recipes')
      .upsert({ group_id: groupId, recipe_id: recipeId, hidden_by: userId });
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from('group_hidden_recipes')
      .delete()
      .eq('group_id', groupId)
      .eq('recipe_id', recipeId);
    if (error) throw new Error(error.message);
  }
}

export async function removeGroupMember(
  groupId: string,
  userId: string,
): Promise<void> {
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function fetchMyPickedGroupsForRecipe(
  recipeId: string,
  userId: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from('group_recipe_picks')
    .select('group_id')
    .eq('recipe_id', recipeId)
    .eq('picked_by', userId);
  if (error) return [];
  return (data ?? []).map((x) => x.group_id as string);
}
