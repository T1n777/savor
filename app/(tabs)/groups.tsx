import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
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
import { deleteGroups, fetchMyGroups } from '@/services/groupService';
import { QUERY_KEYS, runVisibilityCheck } from '@/services/syncService';
import {
  SelectionActionBar,
  type SelectionAction,
} from '@/components/SelectionActionBar';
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

  // Multi-select state (owned groups)
  const [selectionActive, setSelectionActive] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const { data: groups = [], isRefetching, refetch } = useQuery({
    queryKey: QUERY_KEYS.groups,
    queryFn: () => fetchMyGroups(userId),
    enabled: Boolean(userId),
  });

  const selectableIds = useMemo(
    () => groups.filter((g) => g.my_role === 'owner').map((g) => g.id),
    [groups],
  );

  const selectableSet = useMemo(() => new Set(selectableIds), [selectableIds]);

  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => selectableSet.has(id)),
    [selectedIds, selectableSet],
  );

  const activeSelectedSet = useMemo(
    () => new Set(activeSelectedIds),
    [activeSelectedIds],
  );

  const allSelected =
    selectableIds.length > 0 &&
    activeSelectedIds.length === selectableIds.length;

  const exitSelection = useCallback(() => {
    setSelectionActive(false);
    setSelectedIds([]);
  }, []);

  useEffect(() => {
    if (!selectionActive) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      exitSelection();
      return true;
    });
    return () => sub.remove();
  }, [selectionActive, exitSelection]);

  function handleJoinSubmit() {
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    setJoinVisible(false);
    setJoinCode('');
    router.push(`/join/${clean}`);
  }

  function startSelection(groupId: string) {
    setSelectionActive(true);
    setSelectedIds((prev) =>
      prev.includes(groupId) ? prev : [...prev, groupId],
    );
  }

  function toggleSelected(groupId: string) {
    setSelectedIds((prev) =>
      prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId],
    );
  }

  function handleToggleSelectAll() {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableIds);
    }
  }

  const confirmBulkDelete = useCallback(() => {
    const count = activeSelectedIds.length;
    if (count === 0) return;
    const singleName =
      count === 1
        ? groups.find((g) => g.id === activeSelectedIds[0])?.name
        : null;

    Alert.alert(
      singleName ? `Delete "${singleName}"?` : `Delete ${count} groups?`,
      'This removes them for all members and stops sharing recipes through them. Everyone keeps their own recipes and saved private copies.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: count === 1 ? 'Delete Group' : `Delete (${count})`,
          style: 'destructive',
          onPress: async () => {
            setBulkBusy(true);
            try {
              await deleteGroups(activeSelectedIds);
              await runVisibilityCheck();
              await Promise.all([
                qc.invalidateQueries({ queryKey: QUERY_KEYS.groups }),
                qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes }),
              ]);
              exitSelection();
            } catch (err) {
              Alert.alert(
                'Error',
                err instanceof Error ? err.message : 'Could not delete groups',
              );
            } finally {
              setBulkBusy(false);
            }
          },
        },
      ],
    );
  }, [activeSelectedIds, groups, qc, exitSelection]);

  // Extensible bulk actions bar: add more multi-select actions here later.
  const selectionActions = useMemo<SelectionAction[]>(
    () => [
      {
        id: 'delete',
        label: bulkBusy ? 'Deleting…' : 'Delete',
        icon: 'trash-outline',
        destructive: true,
        disabled: bulkBusy,
        onPress: confirmBulkDelete,
      },
    ],
    [bulkBusy, confirmBulkDelete],
  );

  function renderGroup({ item }: { item: GroupSummary }) {
    const isOwner = item.my_role === 'owner';
    const isSelected = selectionActive && activeSelectedSet.has(item.id);
    const dimmedInSelection = selectionActive && !isOwner;

    return (
      <Pressable
        style={[
          styles.card,
          isSelected && styles.cardSelected,
          dimmedInSelection && styles.cardDimmed,
        ]}
        delayLongPress={260}
        onLongPress={() => {
          if (isOwner) startSelection(item.id);
        }}
        onPress={() => {
          if (selectionActive) {
            if (isOwner) toggleSelected(item.id);
          } else {
            router.push(`/group/${item.id}`);
          }
        }}
        accessibilityState={
          selectionActive && isOwner ? { selected: isSelected } : undefined
        }
      >
        <View style={styles.cardHeader}>
          {selectionActive && isOwner ? (
            <View
              style={[
                styles.checkBadge,
                isSelected && styles.checkBadgeSelected,
              ]}
            >
              <Ionicons
                name={isSelected ? 'checkmark' : 'ellipse-outline'}
                size={isSelected ? 15 : 17}
                color={isSelected ? '#FFFFFF' : colors.textMuted}
              />
            </View>
          ) : null}
          <Text style={styles.groupName}>{item.name}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>
              {isOwner ? 'Owner' : 'Member'}
            </Text>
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
      {selectionActive ? (
        <SelectionActionBar
          selectedCount={activeSelectedIds.length}
          totalSelectableCount={selectableIds.length}
          allSelected={allSelected}
          onToggleSelectAll={handleToggleSelectAll}
          onCancel={exitSelection}
          actions={selectionActions}
        />
      ) : (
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
      )}

      <FlatList
        data={groups}
        keyExtractor={(g) => g.id}
        renderItem={renderGroup}
        extraData={{ selectionActive, selectedIds }}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.primary} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="people-outline" size={42} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No groups yet</Text>
            <Text style={styles.emptyText}>
              Create a group to share recipes with family and friends, with custom diet and category controls.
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
    cardSelected: {
      borderColor: colors.primary,
      borderWidth: 1.5,
      backgroundColor: colors.primarySoft,
    },
    cardDimmed: {
      opacity: 0.5,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    checkBadge: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.bg,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkBadgeSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    groupName: { fontSize: 18, fontWeight: '800', color: colors.text, flex: 1 },
    roleBadge: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    roleText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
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
