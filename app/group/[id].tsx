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
import { useLocalSearchParams, useRouter } from 'expo-router';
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
  M3HeroCard,
  M3ScreenHeader,
  M3SegmentedRow,
} from '@/components/M3Primitives';
import {
  DIET_LIMIT_LABELS,
  formatTagLabel,
  SHARE_MODE_LABELS,
  type ContributionMode,
  type DietLimit,
  type ShareMode,
} from '@/types/domain';
import {
  getM3GroupRadius,
  useTheme,
  withAlpha,
  type ThemeColors,
} from '@/lib/theme';

const SHARE_MODES: ShareMode[] = ['all', 'tags', 'manual', 'none'];
const DIET_LIMITS: DietLimit[] = ['any', 'veg', 'veg_egg'];
const CONTRIBUTION_OPTIONS: Array<{ value: ContributionMode; label: string }> = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'owner_only', label: 'Only Me' },
];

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
      <View style={styles.container}>
        <M3ScreenHeader title="Group" onBack={() => router.back()} compact />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </View>
    );
  }

  const isOwner = group.my_role === 'owner';
  const groupRecipes = visibleRecipes.filter((r) => r.group_ids.includes(group.id));
  const hiddenSet = new Set(group.hidden_recipe_ids);

  return (
    <View style={styles.container}>
      <M3ScreenHeader
        title={group.name}
        subtitle={`${DIET_LIMIT_LABELS[group.diet_limit]} · ${group.members.length} ${group.members.length === 1 ? 'member' : 'members'}`}
        onBack={() => router.back()}
        compact
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Owner Invite Hero Card */}
        {isOwner ? (
          <M3HeroCard>
            <View style={{ gap: 4 }}>
              <Text style={styles.heroEyebrow}>INVITE FAMILY & FRIENDS</Text>
              <Text style={styles.heroTitle}>
                {inviteCode ? inviteCode : 'Share this cookbook'}
              </Text>
              <Text style={styles.heroSub}>
                {inviteCode
                  ? '7-day invite code · share via WhatsApp or copy'
                  : 'Generate a temporary invite code so others can join and choose what to share.'}
              </Text>
            </View>

            {inviteCode ? (
              <View style={styles.heroBtnRow}>
                <Pressable
                  style={styles.heroDashedBtn}
                  onPress={async () => {
                    await Clipboard.setStringAsync(inviteCode);
                    Alert.alert('Copied', `Code ${inviteCode} copied.`);
                  }}
                >
                  <Ionicons name="copy-outline" size={16} color={colors.heroText} />
                  <Text style={styles.heroDashedText}>Copy</Text>
                </Pressable>
                <Pressable
                  style={styles.heroPrimaryBtn}
                  onPress={() => void handleShareInvite()}
                >
                  <Ionicons name="share-social-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.heroPrimaryText}>Share</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                style={styles.heroPrimaryBtn}
                onPress={() => void handleCreateInvite()}
              >
                <Ionicons name="key-outline" size={17} color="#FFFFFF" />
                <Text style={styles.heroPrimaryText}>Generate 7-Day Invite Code</Text>
              </Pressable>
            )}
          </M3HeroCard>
        ) : null}

        {/* My Sharing Settings */}
        <Text style={styles.sectionHeading}>My Sharing</Text>
        <View style={styles.previewPill}>
          <Ionicons name="sparkles-outline" size={15} color={colors.info} />
          <Text style={styles.previewText}>
            You&apos;re sharing {previewCount} {previewCount === 1 ? 'recipe' : 'recipes'} here
          </Text>
        </View>

        <View style={styles.stackGroup}>
          {SHARE_MODES.map((mode, idx) => {
            const active = shareMode === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => setShareMode(mode)}
                style={[
                  styles.optionTile,
                  getM3GroupRadius(idx, SHARE_MODES.length, 26, 6),
                  active && styles.optionTileActive,
                ]}
              >
                <Text style={[styles.optionText, active && { fontWeight: '800' }]}>
                  {SHARE_MODE_LABELS[mode]}
                </Text>
                <View
                  style={[
                    styles.checkCircle,
                    active && styles.checkCircleActive,
                  ]}
                >
                  {active ? (
                    <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        {shareMode === 'tags' ? (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>SHARED CATEGORIES</Text>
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
                        backgroundColor: withAlpha(t.color, isDark ? '48' : '2A'),
                      },
                    ]}
                  >
                    <Text style={styles.tagChipText}>{formatTagLabel(t)}</Text>
                    {picked ? (
                      <Ionicons name="checkmark" size={14} color={colors.text} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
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
              trackColor={{ false: colors.surfaceHighest, true: colors.primary }}
              thumbColor={allowEdit ? colors.onPrimary : '#FFFFFF'}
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

        {/* Owner Group Settings */}
        {isOwner ? (
          <>
            <Text style={styles.sectionHeading}>Group Rules</Text>
            <View style={styles.card}>
              <Text style={styles.eyebrow}>DIET LIMIT (ALL CONTRIBUTORS)</Text>
              <View style={styles.pillRow}>
                {DIET_LIMITS.map((l) => {
                  const active = group.diet_limit === l;
                  return (
                    <Pressable
                      key={l}
                      onPress={() => void handleUpdateGroup({ diet_limit: l })}
                      style={[styles.modePill, active && styles.modePillActive]}
                    >
                      <Text
                        style={[
                          styles.modePillText,
                          active && { color: colors.onPrimary },
                        ]}
                      >
                        {DIET_LIMIT_LABELS[l]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.eyebrow, { marginTop: 6 }]}>WHO CAN ADD RECIPES</Text>
              <M3SegmentedRow
                options={CONTRIBUTION_OPTIONS}
                value={group.contributions}
                onChange={(c) => void handleUpdateGroup({ contributions: c })}
              />
            </View>
          </>
        ) : null}

        {/* Members */}
        <Text style={styles.sectionHeading}>Members ({group.members.length})</Text>
        <View style={styles.stackGroup}>
          {group.members.map((m, idx) => (
            <View
              key={m.user_id}
              style={[
                styles.memberTile,
                getM3GroupRadius(idx, group.members.length, 26, 6),
              ]}
            >
              <View style={styles.leadingCircle}>
                <Ionicons name="person-outline" size={18} color={colors.text} />
              </View>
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
                <Pressable
                  style={styles.removeCircle}
                  onPress={() => handleRemoveOrLeave(m.user_id, m.display_name, false)}
                >
                  <Ionicons name="person-remove-outline" size={18} color={colors.danger} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>

        {/* Owner Moderation */}
        {isOwner && (groupRecipes.length > 0 || group.hidden_recipes.length > 0) ? (
          <>
            <Text style={styles.sectionHeading}>Moderate Recipes</Text>
            <View style={styles.stackGroup}>
              {groupRecipes.map((r, idx) => {
                const hidden = hiddenSet.has(r.id);
                const total = groupRecipes.length + group.hidden_recipes.length;
                return (
                  <View
                    key={r.id}
                    style={[
                      styles.memberTile,
                      getM3GroupRadius(idx, total, 26, 6),
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {r.title}
                      </Text>
                      <Text style={styles.muted}>By {r.owner_name}</Text>
                    </View>
                    <Pressable
                      style={styles.modPill}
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

              {group.hidden_recipes.map((h, idx) => {
                const total = groupRecipes.length + group.hidden_recipes.length;
                return (
                  <View
                    key={`hidden-${h.recipe_id}`}
                    style={[
                      styles.memberTile,
                      getM3GroupRadius(groupRecipes.length + idx, total, 26, 6),
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {h.title}
                      </Text>
                      <Text style={styles.muted}>By {h.owner_name} · Hidden</Text>
                    </View>
                    <Pressable
                      style={styles.modPillInfo}
                      onPress={async () => {
                        await setRecipeHiddenInGroup(group.id, h.recipe_id, userId, false);
                        await runVisibilityCheck();
                        await refetch();
                      }}
                    >
                      <Text style={styles.unhideLink}>Unhide</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {/* Danger Action: Delete Group (Owner) or Leave Group (Member) */}
        {isOwner ? (
          <Pressable
            style={[styles.dangerBtn, deletingGroup && { opacity: 0.65 }]}
            disabled={deletingGroup}
            onPress={handleDeleteGroup}
            accessibilityLabel="Delete group"
          >
            <Ionicons name="trash-outline" size={18} color={colors.onDangerContainer} />
            <Text style={styles.dangerBtnText}>
              {deletingGroup ? 'Deleting Group…' : 'Delete Group'}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            style={styles.dangerBtn}
            onPress={() => handleRemoveOrLeave(userId, 'yourself', true)}
          >
            <Ionicons name="exit-outline" size={18} color={colors.onDangerContainer} />
            <Text style={styles.dangerBtnText}>Leave Group</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 56, gap: 12 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    heroEyebrow: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.1,
      color: colors.heroMuted,
    },
    heroTitle: {
      fontSize: 28,
      fontWeight: '800',
      letterSpacing: 1,
      color: colors.heroText,
    },
    heroSub: {
      fontSize: 13,
      fontStyle: 'italic',
      color: colors.heroMuted,
      lineHeight: 19,
    },
    heroBtnRow: { flexDirection: 'row', gap: 10 },
    heroPrimaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      backgroundColor: '#141418',
      borderRadius: 999,
      paddingVertical: 14,
    },
    heroPrimaryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    heroDashedBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      borderRadius: 999,
      paddingVertical: 14,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: 'rgba(20, 20, 24, 0.35)',
    },
    heroDashedText: { color: colors.heroText, fontWeight: '800', fontSize: 14 },
    sectionHeading: {
      fontSize: 20,
      fontWeight: '800',
      letterSpacing: -0.4,
      color: colors.text,
      marginTop: 8,
      paddingHorizontal: 4,
    },
    previewPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 7,
      backgroundColor: colors.infoSoft,
      borderRadius: 999,
      paddingVertical: 8,
      paddingHorizontal: 14,
    },
    previewText: { color: colors.info, fontSize: 13, fontWeight: '700' },
    stackGroup: { gap: 3.5 },
    optionTile: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 15,
      backgroundColor: colors.surface,
    },
    optionTileActive: { backgroundColor: colors.surfaceAlt },
    optionText: { fontSize: 14, fontWeight: '700', color: colors.text },
    checkCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.surfaceHighest,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkCircleActive: { backgroundColor: colors.primary },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 26,
      padding: 18,
      gap: 12,
    },
    eyebrow: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.9,
      color: colors.textMuted,
    },
    tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tagChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.surfaceLow,
    },
    tagChipText: { fontSize: 13, fontWeight: '700', color: colors.text },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
    muted: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
    primaryBtn: {
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingVertical: 15,
      alignItems: 'center',
    },
    primaryBtnText: { color: colors.onPrimary, fontWeight: '800', fontSize: 15 },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    modePill: {
      paddingHorizontal: 15,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: colors.surfaceLow,
    },
    modePillActive: { backgroundColor: colors.primary },
    modePillText: { fontSize: 13, fontWeight: '700', color: colors.text },
    memberTile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    leadingCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    removeCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.dangerSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modPill: {
      backgroundColor: colors.dangerSoft,
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: 999,
    },
    modPillInfo: {
      backgroundColor: colors.infoSoft,
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: 999,
    },
    hideLink: { fontSize: 12, fontWeight: '800', color: colors.danger },
    unhideLink: { fontSize: 12, fontWeight: '800', color: colors.info },
    dangerBtn: {
      marginTop: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.dangerContainer,
      borderRadius: 999,
      paddingVertical: 15,
    },
    dangerBtnText: { color: colors.onDangerContainer, fontWeight: '800', fontSize: 15 },
  });
