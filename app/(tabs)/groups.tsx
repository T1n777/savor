import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { deleteGroup, fetchMyGroups } from '@/services/groupService';
import { QUERY_KEYS, runVisibilityCheck } from '@/services/syncService';
import {
  DIET_LIMIT_LABELS,
  SHARE_MODE_LABELS,
  type GroupSummary,
} from '@/types/domain';
import { useTheme, type ThemeColors } from '@/lib/theme';

export default function GroupsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const qc = useQueryClient();

  const [joinVisible, setJoinVisible] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const { data: groups = [], isRefetching, refetch } = useQuery({
    queryKey: QUERY_KEYS.groups,
    queryFn: () => fetchMyGroups(userId),
    enabled: Boolean(userId),
  });

  function handleJoinSubmit() {
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    setJoinVisible(false);
    setJoinCode('');
    router.push(`/join/${clean}`);
  }

  function confirmDeleteGroup(group: GroupSummary) {
    Alert.alert(
      `Delete "${group.name}"?`,
      'This removes the group for all members and stops sharing recipes through it. Everyone keeps their own recipes and saved private copies.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Group',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteGroup(group.id);
              await runVisibilityCheck();
              await Promise.all([
                qc.invalidateQueries({ queryKey: QUERY_KEYS.groups }),
                qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes }),
              ]);
            } catch (err) {
              Alert.alert(
                'Error',
                err instanceof Error ? err.message : 'Could not delete group',
              );
            }
          },
        },
      ],
    );
  }

  function renderGroup({ item }: { item: GroupSummary }) {
    return (
      <Pressable
        style={styles.card}
        onPress={() => router.push(`/group/${item.id}`)}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.groupName}>{item.name}</Text>
          <View style={styles.headerRight}>
            <View style={styles.roleBadge}>
              <Text style={styles.roleText}>
                {item.my_role === 'owner' ? 'Owner' : 'Member'}
              </Text>
            </View>
            {item.my_role === 'owner' ? (
              <Pressable
                style={styles.deleteIconBtn}
                onPress={(e) => {
                  e.stopPropagation();
                  confirmDeleteGroup(item);
                }}
                hitSlop={8}
                accessibilityLabel={`Delete ${item.name}`}
              >
                <Ionicons name="trash-outline" size={16} color={colors.danger} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.pill}>
            <Ionicons name="leaf-outline" size={13} color={colors.textMuted} />
            <Text style={styles.pillText}>{DIET_LIMIT_LABELS[item.diet_limit]}</Text>
          </View>
          <View style={styles.pill}>
            <Ionicons name="people-outline" size={13} color={colors.textMuted} />
            <Text style={styles.pillText}>
              {item.member_count} {item.member_count === 1 ? 'member' : 'members'}
            </Text>
          </View>
        </View>

        <Text style={styles.shareLine}>
          My sharing: <Text style={{ fontWeight: '700' }}>{SHARE_MODE_LABELS[item.my_share_mode]}</Text>
          {item.my_allow_edit ? ' · Others can edit' : ''}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topActions}>
        <Pressable
          style={styles.primaryBtn}
          onPress={() => router.push('/group/new')}
        >
          <Ionicons name="add-circle-outline" size={19} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Create Group</Text>
        </Pressable>
        <Pressable
          style={styles.secondaryBtn}
          onPress={() => setJoinVisible(true)}
        >
          <Ionicons name="key-outline" size={18} color={colors.primaryDark} />
          <Text style={styles.secondaryBtnText}>Join with Code</Text>
        </Pressable>
      </View>

      <FlatList
        data={groups}
        keyExtractor={(g) => g.id}
        renderItem={renderGroup}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.primary} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="people-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No groups yet</Text>
            <Text style={styles.emptyText}>
              Create a Family group to share all recipes, or a Veg Friends group with a Veg-only limit.
            </Text>
          </View>
        }
      />

      <Modal visible={joinVisible} transparent animationType="fade" onRequestClose={() => setJoinVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Join a Group</Text>
            <Text style={styles.modalSub}>Enter the 6-character invite code shared with you.</Text>
            <TextInput
              style={styles.codeInput}
              placeholder="e.g. AB3K7P"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              maxLength={10}
              value={joinCode}
              onChangeText={setJoinCode}
              onSubmitEditing={handleJoinSubmit}
            />
            <View style={styles.modalBtns}>
              <Pressable onPress={() => setJoinVisible(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleJoinSubmit} style={styles.confirmBtn}>
                <Text style={styles.confirmText}>Continue</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    topActions: {
      flexDirection: 'row',
      gap: 10,
      padding: 16,
      paddingBottom: 8,
    },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingVertical: 12,
      borderRadius: 12,
    },
    primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    secondaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primarySoft,
      paddingVertical: 12,
      borderRadius: 12,
    },
    secondaryBtnText: { color: colors.primaryDark, fontWeight: '700', fontSize: 14 },
    list: { padding: 16, paddingTop: 8, gap: 12 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 10,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    groupName: { fontSize: 18, fontWeight: '800', color: colors.text, flex: 1 },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    roleBadge: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    roleText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
    deleteIconBtn: {
      width: 30,
      height: 30,
      borderRadius: 9,
      backgroundColor: colors.dangerSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.bg,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pillText: { fontSize: 12, fontWeight: '600', color: colors.text },
    shareLine: { fontSize: 13, color: colors.textMuted },
    empty: { alignItems: 'center', paddingVertical: 56, paddingHorizontal: 28, gap: 8 },
    emptyTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
    emptyText: { fontSize: 14, color: colors.textMuted, textAlign: 'center', lineHeight: 20 },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      padding: 20,
    },
    modalCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 20,
      gap: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalTitle: { fontSize: 19, fontWeight: '800', color: colors.text },
    modalSub: { fontSize: 13, color: colors.textMuted },
    codeInput: {
      borderWidth: 1.5,
      borderColor: colors.primary,
      borderRadius: 12,
      padding: 12,
      fontSize: 22,
      fontWeight: '800',
      letterSpacing: 4,
      textAlign: 'center',
      color: colors.text,
      backgroundColor: colors.bg,
    },
    modalBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
    cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
    cancelText: { color: colors.textMuted, fontWeight: '600' },
    confirmBtn: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingHorizontal: 18,
      paddingVertical: 10,
    },
    confirmText: { color: '#FFFFFF', fontWeight: '700' },
  });
