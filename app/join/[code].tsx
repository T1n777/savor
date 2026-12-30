import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { previewInvite, redeemInvite } from '@/services/groupService';
import { fetchMyTags } from '@/services/tagService';
import { QUERY_KEYS } from '@/services/syncService';
import { M3HeroCard, M3ScreenHeader } from '@/components/M3Primitives';
import {
  DIET_LIMIT_LABELS,
  formatTagLabel,
  SHARE_MODE_LABELS,
  type ShareMode,
} from '@/types/domain';
import {
  getM3GroupRadius,
  useTheme,
  withAlpha,
  type ThemeColors,
} from '@/lib/theme';

const SHARE_MODES: ShareMode[] = ['all', 'tags', 'manual', 'none'];

export default function JoinGroupScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { code } = useLocalSearchParams<{ code: string }>();
  const normalizedCode = (code ?? '').trim().toUpperCase();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const qc = useQueryClient();

  const [shareMode, setShareMode] = useState<ShareMode>('manual');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [allowEdit, setAllowEdit] = useState(false);
  const [joining, setJoining] = useState(false);

  const { data: preview, isLoading, error } = useQuery({
    queryKey: ['invite-preview', normalizedCode],
    queryFn: () => previewInvite(normalizedCode),
    enabled: Boolean(normalizedCode && userId),
  });

  const { data: myTags = [] } = useQuery({
    queryKey: QUERY_KEYS.tags,
    queryFn: () => fetchMyTags(userId),
    enabled: Boolean(userId),
  });

  async function handleJoin() {
    setJoining(true);
    try {
      const groupId = await redeemInvite(
        normalizedCode,
        shareMode,
        selectedTagIds,
        allowEdit,
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: QUERY_KEYS.groups }),
        qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes }),
      ]);
      router.replace(`/group/${groupId}`);
    } catch (err) {
      Alert.alert('Could not join', err instanceof Error ? err.message : 'Unexpected error');
    } finally {
      setJoining(false);
    }
  }

  if (isLoading) {
    return (
      <View style={styles.container}>
        <M3ScreenHeader title="Join Group" onBack={() => router.back()} compact />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </View>
    );
  }

  if (error || !preview) {
    return (
      <View style={styles.container}>
        <M3ScreenHeader title="Join Group" onBack={() => router.back()} compact />
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={40} color={colors.danger} />
          <Text style={styles.errorText}>
            {error instanceof Error ? error.message : 'Invalid or expired invite code.'}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <M3ScreenHeader
        title="Join Group"
        subtitle={`Invite code ${normalizedCode}`}
        onBack={() => router.back()}
        compact
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <M3HeroCard>
          <View style={{ gap: 4 }}>
            <Text style={styles.heroEyebrow}>YOU&apos;RE INVITED TO</Text>
            <Text style={styles.groupName}>{preview.group_name}</Text>
            <Text style={styles.heroMeta}>
              By {preview.owner_name} · {DIET_LIMIT_LABELS[preview.diet_limit]}
            </Text>
            <Text style={styles.heroMeta}>
              {preview.contributions === 'everyone'
                ? 'Everyone can contribute recipes.'
                : 'Only the owner adds recipes to this group.'}
            </Text>
          </View>
        </M3HeroCard>

        <Text style={styles.sectionHeading}>What will you share?</Text>
        <Text style={styles.muted}>You can change this anytime.</Text>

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
                  {mode === 'manual' ? ' (default)' : ''}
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
              <Text style={styles.optionText}>Allow members to edit my recipes</Text>
              <Text style={styles.muted}>
                Off by default. Diet, categories, and delete always stay yours.
              </Text>
            </View>
            <Switch
              value={allowEdit}
              onValueChange={setAllowEdit}
              trackColor={{ false: colors.surfaceHighest, true: colors.primary }}
              thumbColor={allowEdit ? colors.onPrimary : '#FFFFFF'}
            />
          </View>
        </View>

        <Pressable
          style={[styles.joinBtn, joining && { opacity: 0.65 }]}
          disabled={joining}
          onPress={() => void handleJoin()}
        >
          <Text style={styles.joinBtnText}>
            {joining
              ? 'Joining…'
              : preview.already_member
                ? 'Update My Settings'
                : `Join ${preview.group_name}`}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 48, gap: 12 },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      gap: 10,
    },
    errorText: { fontSize: 15, color: colors.danger, textAlign: 'center' },
    heroEyebrow: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.1,
      color: colors.heroMuted,
    },
    groupName: {
      fontSize: 28,
      fontWeight: '800',
      letterSpacing: -0.6,
      color: colors.heroText,
    },
    heroMeta: {
      fontSize: 13,
      fontStyle: 'italic',
      color: colors.heroMuted,
    },
    sectionHeading: {
      fontSize: 20,
      fontWeight: '800',
      letterSpacing: -0.4,
      color: colors.text,
      marginTop: 6,
      paddingHorizontal: 4,
    },
    muted: { fontSize: 12, color: colors.textMuted, paddingHorizontal: 4 },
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
      padding: 16,
      gap: 10,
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
    joinBtn: {
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingVertical: 16,
      alignItems: 'center',
      marginTop: 4,
    },
    joinBtnText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
  });
