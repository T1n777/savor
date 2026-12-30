import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { INVITE_BASE_URL } from '@/lib/supabase';
import {
  countMySharedRecipes,
  createInvite,
  deleteGroup,
  fetchGroupDetail,
  removeGroupMember,
  setMemberSharing,
  setRecipeHiddenInGroup,
  updateGroupSettings,
} from '@/services/groupService';
import { fetchMyTags } from '@/services/tagService';
import { fetchAllVisibleRecipes } from '@/services/recipeService';
import { QUERY_KEYS, runVisibilityCheck } from '@/services/syncService';
import {
  DIET_LIMIT_LABELS,
  formatTagLabel,
  SHARE_MODE_LABELS,
  type ContributionMode,
  type DietLimit,
  type ShareMode,
} from '@/types/domain';
import { useTheme, withAlpha, type ThemeColors } from '@/lib/theme';

const SHARE_MODES: ShareMode[] = ['all', 'tags', 'manual', 'none'];
const DIET_LIMITS: DietLimit[] = ['any', 'veg', 'veg_egg'];

export default function GroupDetailScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const qc = useQueryClient();

  const [shareMode, setShareMode] = useState<ShareMode>('manual');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [allowEdit, setAllowEdit] = useState(false);
  const [previewCount, setPreviewCount] = useState<number>(0);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [savingShare, setSavingShare] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const { data: group, isLoading, refetch } = useQuery({
    queryKey: QUERY_KEYS.groupDetail(id ?? ''),
    queryFn: () => fetchGroupDetail(id!, userId),
    enabled: Boolean(id && userId),
  });

  const { data: myTags = [] } = useQuery({
    queryKey: QUERY_KEYS.tags,
    queryFn: () => fetchMyTags(userId),
    enabled: Boolean(userId),
  });

  const { data: visibleRecipes = [] } = useQuery({
    queryKey: QUERY_KEYS.recipes,
    queryFn: () => fetchAllVisibleRecipes(userId),
    enabled: Boolean(userId),
  });

  useEffect(() => {
    if (group && !hydrated) {
      setShareMode(group.my_share_mode);
      setSelectedTagIds(group.my_share_tag_ids);
      setAllowEdit(group.my_allow_edit);
      setHydrated(true);
    }
  }, [group, hydrated]);

  // Live preview of "You're sharing N recipes here"
  useEffect(() => {
    if (!id) return;
    let active = true;
    void countMySharedRecipes(id, shareMode, selectedTagIds).then((n) => {
      if (active) setPreviewCount(n);
    });
    return () => {
      active = false;
    };
  }, [id, shareMode, selectedTagIds, group?.diet_limit, group?.contributions]);

  async function handleSaveSharing() {
    if (!id) return;
    setSavingShare(true);
    try {
      await setMemberSharing(id, shareMode, selectedTagIds, allowEdit);
      await Promise.all([
        refetch(),
        qc.invalidateQueries({ queryKey: QUERY_KEYS.groups }),
        qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes }),
      ]);
      Alert.alert('Updated', 'Your sharing preferences take effect immediately.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSavingShare(false);
    }
  }

  async function handleCreateInvite() {
    if (!id) return;
    try {
      const inv = await createInvite(id, 7, null);
      setInviteCode(inv.code);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not create invite');
    }
  }

  async function handleShareInvite() {
    if (!group || !inviteCode) return;
    const link = INVITE_BASE_URL
      ? `${INVITE_BASE_URL.replace(/\/$/, '')}?code=${inviteCode}`
      : `savor://join/${inviteCode}`;
    await Share.share({
      message: `Join our "${group.name}" cookbook on Savor!\n\nCode: ${inviteCode}\nLink: ${link}`,
    });
  }

  async function handleUpdateGroup(patch: {
    diet_limit?: DietLimit;
    contributions?: ContributionMode;
  }) {
    if (!id) return;
    try {
      await updateGroupSettings(id, patch);
      await runVisibilityCheck();
      await refetch();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Update failed');
    }
  }

  function handleRemoveOrLeave(targetUserId: string, name: string, isSelf: boolean) {
    if (!id) return;
    Alert.alert(
      isSelf ? 'Leave group?' : `Remove ${name}?`,
      isSelf
        ? 'You will lose access to shared recipes here, keeping only copies you saved.'
        : 'They will immediately lose access to recipes shared through this group.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isSelf ? 'Leave' : 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeGroupMember(id, targetUserId);
            await runVisibilityCheck();
            if (isSelf) {
              router.replace('/(tabs)/groups');
            } else {
              await refetch();
            }
          },
        },
      ],
    );
  }

  function handleDeleteGroup() {
    if (!id || !group) return;
    Alert.alert(
      `Delete "${group.name}"?`,
      'This removes the group for all members and immediately stops sharing recipes through it. Everyone keeps their own recipes and saved private copies.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Group',
          style: 'destructive',
          onPress: async () => {
            setDeletingGroup(true);
            try {
              await deleteGroup(id);
              await runVisibilityCheck();
              await Promise.all([
                qc.invalidateQueries({ queryKey: QUERY_KEYS.groups }),
                qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes }),
              ]);
              router.replace('/(tabs)/groups');
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not delete group');
              setDeletingGroup(false);
            }
          },
        },
      ],
    );
  }

  if (isLoading || !group) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const isOwner = group.my_role === 'owner';
  const groupRecipes = visibleRecipes.filter((r) => r.group_ids.includes(group.id));
  const hiddenSet = new Set(group.hidden_recipe_ids);

  return (
    <>
      <Stack.Screen options={{ title: group.name }} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* My Sharing Settings */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>My Sharing in {group.name}</Text>
          <View style={styles.previewBadge}>
            <Text style={styles.previewText}>
              You&apos;re sharing {previewCount} {previewCount === 1 ? 'recipe' : 'recipes'} here
            </Text>
          </View>

          {SHARE_MODES.map((mode) => {
            const active = shareMode === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => setShareMode(mode)}
                style={[styles.option, active && styles.optionActive]}
              >
                <Ionicons
                  name={active ? 'radio-button-on' : 'radio-button-off'}
                  size={19}
                  color={active ? colors.primary : colors.textMuted}
                />
                <Text style={[styles.optionText, active && { color: colors.primaryDark }]}>
                  {SHARE_MODE_LABELS[mode]}
                </Text>
              </Pressable>
            );
          })}

          {shareMode === 'tags' ? (
            <View style={styles.tagWrap}>
              {myTags.map((t) => {
                const picked = selectedTagIds.includes(t.id);
                return (
                  <Pressable
                    key={t.id}
                    onPress={() =>
                      setSelectedTagIds((prev) =>
                        picked ? prev.filter((x) => x !== t.id) : [...prev, t.id],
                      )
                    }
                    style={[
                      styles.tagChip,
                      picked && {
                        backgroundColor: withAlpha(t.color, isDark ? '40' : '22'),
                        borderColor: t.color,
                      },
                    ]}
                  >
                    <Text style={styles.tagChipText}>{formatTagLabel(t)}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Allow members to edit my recipes</Text>
              <Text style={styles.muted}>
                Members can edit ingredients/steps only (never diet, categories, privacy, or delete).
              </Text>
            </View>
            <Switch
              value={allowEdit}
              onValueChange={setAllowEdit}
              trackColor={{ false: colors.surfaceAlt, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <Pressable
            style={styles.primaryBtn}
            disabled={savingShare}
            onPress={() => void handleSaveSharing()}
          >
            <Text style={styles.primaryBtnText}>
              {savingShare ? 'Saving…' : 'Save Sharing Rules'}
            </Text>
          </Pressable>
        </View>

        {/* Owner Invite Card */}
        {isOwner ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Invite Family or Friends</Text>
            {inviteCode ? (
              <>
                <View style={styles.codeBox}>
                  <Text style={styles.codeText}>{inviteCode}</Text>
                </View>
                <View style={styles.rowBtns}>
                  <Pressable
                    style={styles.secBtn}
                    onPress={async () => {
                      await Clipboard.setStringAsync(inviteCode);
                      Alert.alert('Copied', `Code ${inviteCode} copied.`);
                    }}
                  >
                    <Ionicons name="copy-outline" size={16} color={colors.primaryDark} />
                    <Text style={styles.secBtnText}>Copy Code</Text>
                  </Pressable>
                  <Pressable style={styles.primaryBtnFlex} onPress={() => void handleShareInvite()}>
                    <Ionicons name="share-social-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Share on WhatsApp</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <Pressable style={styles.secBtn} onPress={() => void handleCreateInvite()}>
                <Ionicons name="key-outline" size={16} color={colors.primaryDark} />
                <Text style={styles.secBtnText}>Generate 7-Day Invite Code</Text>
              </Pressable>
            )}
          </View>
        ) : null}

        {/* Owner Group Settings */}
        {isOwner ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Group Rules (Owner)</Text>
            <Text style={styles.muted}>Diet limit (enforced for every contributor):</Text>
            <View style={styles.pillRow}>
              {DIET_LIMITS.map((l) => (
                <Pressable
                  key={l}
                  onPress={() => void handleUpdateGroup({ diet_limit: l })}
                  style={[styles.modePill, group.diet_limit === l && styles.modePillActive]}
                >
                  <Text
                    style={[
                      styles.modePillText,
                      group.diet_limit === l && { color: '#FFFFFF' },
                    ]}
                  >
                    {DIET_LIMIT_LABELS[l]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.muted}>Who can add recipes:</Text>
            <View style={styles.pillRow}>
              {(['everyone', 'owner_only'] as ContributionMode[]).map((c) => (
                <Pressable
                  key={c}
                  onPress={() => void handleUpdateGroup({ contributions: c })}
                  style={[styles.modePill, group.contributions === c && styles.modePillActive]}
                >
                  <Text
                    style={[
                      styles.modePillText,
                      group.contributions === c && { color: '#FFFFFF' },
                    ]}
                  >
                    {c === 'everyone' ? 'Everyone' : 'Only Me'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {/* Members */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Members ({group.members.length})</Text>
          {group.members.map((m) => (
            <View key={m.user_id} style={styles.memberRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>
                  {m.display_name} {m.user_id === userId ? '(You)' : ''}
                </Text>
                <Text style={styles.muted}>
                  {m.role === 'owner' ? 'Owner' : 'Member'} · {SHARE_MODE_LABELS[m.share_mode]}
                  {m.allow_edit ? ' · Can edit' : ''}
                </Text>
              </View>
              {isOwner && m.user_id !== userId ? (
                <Pressable onPress={() => handleRemoveOrLeave(m.user_id, m.display_name, false)}>
                  <Ionicons name="person-remove-outline" size={20} color={colors.danger} />
                </Pressable>
              ) : null}
            </View>
          ))}

          {!isOwner ? (
            <Pressable
              style={styles.leaveBtn}
              onPress={() => handleRemoveOrLeave(userId, 'yourself', true)}
            >
              <Text style={styles.leaveText}>Leave Group</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Owner Moderation: Hide/Unhide recipes */}
        {isOwner && (groupRecipes.length > 0 || group.hidden_recipes.length > 0) ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Moderate Recipes in Group</Text>
            {groupRecipes.map((r) => {
              const hidden = hiddenSet.has(r.id);
              return (
                <View key={r.id} style={styles.memberRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{r.title}</Text>
                    <Text style={styles.muted}>By {r.owner_name}</Text>
                  </View>
                  <Pressable
                    onPress={async () => {
                      await setRecipeHiddenInGroup(group.id, r.id, userId, !hidden);
                      await runVisibilityCheck();
                      await refetch();
                    }}
                  >
                    <Text style={styles.hideLink}>{hidden ? 'Unhide' : 'Hide'}</Text>
                  </Pressable>
                </View>
              );
            })}

            {group.hidden_recipes.length > 0 ? (
              <>
                <Text style={[styles.muted, { marginTop: 6, fontWeight: '700' }]}>
                  Hidden from this group ({group.hidden_recipes.length})
                </Text>
                {group.hidden_recipes.map((h) => (
                  <View key={`hidden-${h.recipe_id}`} style={styles.memberRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{h.title}</Text>
                      <Text style={styles.muted}>By {h.owner_name} · Hidden</Text>
                    </View>
                    <Pressable
                      onPress={async () => {
                        await setRecipeHiddenInGroup(group.id, h.recipe_id, userId, false);
                        await runVisibilityCheck();
                        await refetch();
                      }}
                    >
                      <Text style={styles.unhideLink}>Unhide</Text>
                    </Pressable>
                  </View>
                ))}
              </>
            ) : null}
          </View>
        ) : null}

        {isOwner ? (
          <Pressable
            style={[styles.deleteGroupBtn, deletingGroup && { opacity: 0.65 }]}
            disabled={deletingGroup}
            onPress={handleDeleteGroup}
            accessibilityLabel="Delete group"
          >
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
            <Text style={styles.deleteGroupText}>
              {deletingGroup ? 'Deleting Group…' : 'Delete Group'}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 16, gap: 14, paddingBottom: 48 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 10,
    },
    cardTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
    previewBadge: {
      backgroundColor: colors.infoSoft,
      borderRadius: 10,
      paddingVertical: 8,
      paddingHorizontal: 12,
    },
    previewText: { color: colors.info, fontSize: 13, fontWeight: '700' },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    optionActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
    optionText: { fontSize: 14, fontWeight: '700', color: colors.text },
    tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    tagChip: {
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    tagChipText: { fontSize: 12, fontWeight: '700', color: colors.text },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
    rowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
    muted: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
    primaryBtn: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 12,
      alignItems: 'center',
    },
    primaryBtnFlex: {
      flex: 1.4,
      flexDirection: 'row',
      gap: 6,
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    secBtn: {
      flex: 1,
      flexDirection: 'row',
      gap: 6,
      backgroundColor: colors.primarySoft,
      borderRadius: 12,
      paddingVertical: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secBtnText: { color: colors.primaryDark, fontWeight: '700', fontSize: 13 },
    codeBox: {
      backgroundColor: colors.bg,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 14,
      alignItems: 'center',
    },
    codeText: {
      fontSize: 28,
      fontWeight: '800',
      letterSpacing: 6,
      color: colors.primaryDark,
    },
    rowBtns: { flexDirection: 'row', gap: 8 },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    modePill: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    modePillActive: { backgroundColor: colors.primary, borderColor: colors.primaryDark },
    modePillText: { fontSize: 12, fontWeight: '700', color: colors.text },
    memberRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    hideLink: { fontSize: 13, fontWeight: '700', color: colors.danger },
    unhideLink: { fontSize: 13, fontWeight: '700', color: colors.info },
    leaveBtn: {
      marginTop: 4,
      backgroundColor: colors.dangerSoft,
      borderRadius: 12,
      paddingVertical: 11,
      alignItems: 'center',
    },
    leaveText: { color: colors.danger, fontWeight: '700', fontSize: 14 },
    deleteGroupBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.danger,
      borderRadius: 14,
      paddingVertical: 13,
    },
    deleteGroupText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
  });
