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
import { M3ScreenHeader, M3SheetHandle } from '@/components/M3Primitives';
import {
  SelectionActionBar,
  type SelectionAction,
} from '@/components/SelectionActionBar';
import {
  DIET_LIMIT_LABELS,
  SHARE_MODE_LABELS,
  type GroupSummary,
} from '@/types/domain';
import { getM3GroupRadius, useTheme, type ThemeColors } from '@/lib/theme';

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

  function renderGroup({ item, index }: { item: GroupSummary; index: number }) {
    const isOwner = item.my_role === 'owner';
    const isSelected = selectionActive && activeSelectedSet.has(item.id);
    const dimmedInSelection = selectionActive && !isOwner;
    const groupRadii = getM3GroupRadius(index, groups.length, 26, 6);

    return (
      <Pressable
        style={[
          styles.card,
          groupRadii,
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
        <View
          style={[
            styles.leadingCircle,
            isSelected && styles.leadingCircleSelected,
          ]}
        >
          <Ionicons
            name={
              selectionActive && isOwner
                ? isSelected
                  ? 'checkmark'
                  : 'ellipse-outline'
                : 'people-outline'
            }
            size={20}
            color={isSelected ? colors.onPrimary : colors.text}
          />
        </View>

        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.cardHeader}>
            <Text style={styles.groupName} numberOfLines={1}>
              {item.name}
            </Text>
            <View style={styles.roleBadge}>
              <Text style={styles.roleText}>
                {isOwner ? 'Owner' : 'Member'}
              </Text>
            </View>
          </View>

          <Text style={styles.shareLine} numberOfLines={1}>
            {DIET_LIMIT_LABELS[item.diet_limit]} · {item.member_count}{' '}
            {item.member_count === 1 ? 'member' : 'members'}
          </Text>

          <Text style={styles.shareSub} numberOfLines={1}>
            Sharing: {SHARE_MODE_LABELS[item.my_share_mode]}
            {item.my_allow_edit ? ' · Collaborative' : ''}
          </Text>
        </View>

        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>
    );
  }

  return (
    <View style={styles.container}>
      <M3ScreenHeader
        title="Groups"
        subtitle={
          groups.length === 0
            ? 'Share recipes with family & friends'
            : `${groups.length} ${groups.length === 1 ? 'group' : 'groups'} connected`
        }
      />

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
            <Ionicons name="add" size={19} color={colors.onPrimary} />
            <Text style={styles.primaryBtnText}>Create Group</Text>
          </Pressable>
          <Pressable
            style={styles.dashedBtn}
            onPress={() => setJoinVisible(true)}
          >
            <Ionicons name="key-outline" size={17} color={colors.text} />
            <Text style={styles.dashedBtnText}>Join with Code</Text>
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
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyCircle}>
              <Ionicons name="people-outline" size={28} color={colors.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>No groups yet</Text>
            <Text style={styles.emptyText}>
              Create a group to share recipes with family and friends, with custom diet and category controls.
            </Text>
          </View>
        }
      />

      <Modal
        visible={joinVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setJoinVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <M3SheetHandle />
            <Text style={styles.modalTitle}>Join a Group</Text>
            <Text style={styles.modalSub}>
              Enter the 6-character invite code shared with you.
            </Text>
            <TextInput
              style={styles.codeInput}
              placeholder="AB3K7P"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              maxLength={10}
              value={joinCode}
              onChangeText={setJoinCode}
              onSubmitEditing={handleJoinSubmit}
            />
            <View style={styles.modalBtns}>
              <Pressable
                onPress={() => setJoinVisible(false)}
                style={styles.cancelBtn}
              >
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
      paddingHorizontal: 18,
      paddingTop: 4,
      paddingBottom: 10,
    },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingVertical: 14,
      borderRadius: 999,
    },
    primaryBtnText: {
      color: colors.onPrimary,
      fontWeight: '800',
      fontSize: 14,
    },
    dashedBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 14,
      borderRadius: 999,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.border,
    },
    dashedBtnText: {
      color: colors.text,
      fontWeight: '700',
      fontSize: 14,
    },
    list: {
      paddingHorizontal: 18,
      paddingTop: 6,
      paddingBottom: 36,
      gap: 3.5,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      padding: 16,
      gap: 14,
    },
    cardSelected: {
      backgroundColor: colors.surfaceAlt,
    },
    cardDimmed: {
      opacity: 0.45,
    },
    leadingCircle: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    leadingCircleSelected: {
      backgroundColor: colors.primary,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    groupName: {
      fontSize: 17,
      fontWeight: '800',
      letterSpacing: -0.2,
      color: colors.text,
      flex: 1,
    },
    roleBadge: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    roleText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textMuted,
    },
    shareLine: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textMuted,
    },
    shareSub: {
      fontSize: 12,
      color: colors.textMuted,
    },
    empty: {
      alignItems: 'center',
      paddingVertical: 60,
      paddingHorizontal: 28,
      gap: 10,
    },
    emptyCircle: {
      width: 58,
      height: 58,
      borderRadius: 29,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
    },
    emptyText: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    modalSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 28,
      gap: 14,
    },
    modalTitle: {
      fontSize: 24,
      fontWeight: '800',
      letterSpacing: -0.5,
      color: colors.text,
    },
    modalSub: {
      fontSize: 13,
      color: colors.textMuted,
    },
    codeInput: {
      borderRadius: 20,
      paddingVertical: 14,
      paddingHorizontal: 16,
      fontSize: 24,
      fontWeight: '800',
      letterSpacing: 5,
      textAlign: 'center',
      color: colors.text,
      backgroundColor: colors.surfaceLow,
    },
    modalBtns: {
      flexDirection: 'row',
      gap: 10,
    },
    cancelBtn: {
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderRadius: 999,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelText: {
      color: colors.textMuted,
      fontWeight: '700',
    },
    confirmBtn: {
      flex: 1,
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingVertical: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    confirmText: {
      color: colors.onPrimary,
      fontWeight: '800',
      fontSize: 15,
    },
  });
