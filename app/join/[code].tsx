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
import {
  DIET_LIMIT_LABELS,
  formatTagLabel,
  SHARE_MODE_LABELS,
  type ShareMode,
} from '@/types/domain';
import { useTheme, withAlpha, type ThemeColors } from '@/lib/theme';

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
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error || !preview) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={40} color={colors.danger} />
        <Text style={styles.errorText}>
          {error instanceof Error ? error.message : 'Invalid or expired invite code.'}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <Text style={styles.eyebrow}>YOU&apos;RE INVITED TO</Text>
        <Text style={styles.groupName}>{preview.group_name}</Text>
        <Text style={styles.meta}>
          Created by {preview.owner_name} · {DIET_LIMIT_LABELS[preview.diet_limit]}
        </Text>
        <Text style={styles.meta}>
          {preview.contributions === 'everyone'
            ? 'Everyone can contribute recipes.'
            : 'Only the owner adds recipes to this group.'}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>What would you like to share with this group?</Text>
        <Text style={styles.muted}>You can change this anytime.</Text>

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
                size={20}
                color={active ? colors.primary : colors.textMuted}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.optionText, active && { color: colors.primaryDark }]}>
                  {SHARE_MODE_LABELS[mode]}
                  {mode === 'manual' ? ' (default)' : ''}
                </Text>
              </View>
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
            <Text style={styles.optionText}>Allow members to edit my recipes</Text>
            <Text style={styles.muted}>Off by default. Diet, categories, and delete always stay yours.</Text>
          </View>
          <Switch
            value={allowEdit}
            onValueChange={setAllowEdit}
            trackColor={{ false: colors.surfaceAlt, true: colors.primary }}
            thumbColor="#FFFFFF"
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
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 16, gap: 14, paddingBottom: 48 },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      gap: 10,
      backgroundColor: colors.bg,
    },
    errorText: { fontSize: 15, color: colors.danger, textAlign: 'center' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 10,
    },
    eyebrow: { fontSize: 11, fontWeight: '800', color: colors.primary, letterSpacing: 1 },
    groupName: { fontSize: 24, fontWeight: '800', color: colors.text },
    meta: { fontSize: 13, color: colors.textMuted },
    cardTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
    muted: { fontSize: 12, color: colors.textMuted },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 11,
      paddingHorizontal: 12,
      borderRadius: 12,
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
    joinBtn: {
      backgroundColor: colors.primary,
      borderRadius: 14,
      paddingVertical: 15,
      alignItems: 'center',
    },
    joinBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  });
