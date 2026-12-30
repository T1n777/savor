import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { deleteRecipes, fetchAllVisibleRecipes } from '@/services/recipeService';
import { fetchMyGroups } from '@/services/groupService';
import { fetchMyTags } from '@/services/tagService';
import { getSignedMediaUrls } from '@/services/mediaService';
import {
  filterRecipes,
  uniqueCategories,
  type LibraryScope,
  type TagMatchMode,
} from '@/services/recipeFilter';
import { QUERY_KEYS, runVisibilityCheck } from '@/services/syncService';
import { DietBadge } from '@/components/DietBadge';
import { FilterDropdownModal } from '@/components/FilterDropdownModal';
import {
  SelectionActionBar,
  type SelectionAction,
} from '@/components/SelectionActionBar';
import {
  formatDietLabel,
  formatTagLabel,
  type Diet,
  type RecipeSummary,
} from '@/types/domain';
import { useTheme, withAlpha, type ThemeColors } from '@/lib/theme';

export default function LibraryScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const qc = useQueryClient();

  const [scope, setScope] = useState<LibraryScope>('mine');
  const [selectedDiets, setSelectedDiets] = useState<Diet[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagMatchMode, setTagMatchMode] = useState<TagMatchMode>('any');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Multi-select state (My Recipes)
  const [selectionActive, setSelectionActive] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const { data: recipes = [], refetch } = useQuery({
    queryKey: QUERY_KEYS.recipes,
    queryFn: () => fetchAllVisibleRecipes(userId),
    enabled: Boolean(userId),
  });

  const { data: myTags = [] } = useQuery({
    queryKey: QUERY_KEYS.tags,
    queryFn: () => fetchMyTags(userId),
    enabled: Boolean(userId),
  });

  const { data: groups = [] } = useQuery({
    queryKey: QUERY_KEYS.groups,
    queryFn: () => fetchMyGroups(userId),
    enabled: Boolean(userId),
  });

  const availableCategories = useMemo(
    () => uniqueCategories(recipes, scope === 'mine' ? myTags : []),
    [recipes, myTags, scope],
  );

  const categoryLookup = useMemo(() => {
    const map = new Map<string, (typeof availableCategories)[number]>();
    for (const c of availableCategories) {
      map.set(c.name.toLowerCase(), c);
    }
    return map;
  }, [availableCategories]);

  const filtered = useMemo(
    () =>
      filterRecipes(recipes, {
        currentUserId: userId,
        scope,
        diets: selectedDiets,
        tagNames: selectedTags,
        tagMatchMode,
        search,
        groupId: scope === 'shared' ? selectedGroupId : null,
      }),
    [
      recipes,
      userId,
      scope,
      selectedDiets,
      selectedTags,
      tagMatchMode,
      search,
      selectedGroupId,
    ],
  );

  const selectableIds = useMemo(
    () => (scope === 'mine' ? filtered.map((r) => r.id) : []),
    [scope, filtered],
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

  // Exit selection mode when switching away from My Recipes.
  useEffect(() => {
    if (scope !== 'mine' && selectionActive) {
      exitSelection();
    }
  }, [scope, selectionActive, exitSelection]);

  // Allow hardware back button on Android to cleanly exit selection mode.
  useEffect(() => {
    if (!selectionActive) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      exitSelection();
      return true;
    });
    return () => sub.remove();
  }, [selectionActive, exitSelection]);

  const coverIds = useMemo(
    () =>
      filtered
        .map((r) => r.cover_media_id)
        .filter((id): id is string => Boolean(id)),
    [filtered],
  );

  const { data: signedUrls = {} } = useQuery({
    queryKey: QUERY_KEYS.mediaUrls(coverIds),
    queryFn: () => getSignedMediaUrls(coverIds),
    enabled: coverIds.length > 0,
    staleTime: 1000 * 60 * 30,
  });

  const activeFilterCount =
    selectedDiets.length +
    selectedTags.length +
    (scope === 'shared' && selectedGroupId ? 1 : 0);

  function toggleDiet(d: Diet) {
    setSelectedDiets((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d],
    );
  }

  function toggleTag(name: string) {
    setSelectedTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === name.toLowerCase());
      return exists
        ? prev.filter((t) => t.toLowerCase() !== name.toLowerCase())
        : [...prev, name];
    });
  }

  function clearAllFilters() {
    setSelectedDiets([]);
    setSelectedTags([]);
    setSelectedGroupId(null);
    setTagMatchMode('any');
  }

  function startSelection(recipeId: string) {
    if (scope !== 'mine') return;
    setSelectionActive(true);
    setSelectedIds((prev) =>
      prev.includes(recipeId) ? prev : [...prev, recipeId],
    );
  }

  function toggleSelected(recipeId: string) {
    setSelectedIds((prev) =>
      prev.includes(recipeId)
        ? prev.filter((id) => id !== recipeId)
        : [...prev, recipeId],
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
    const singleTitle =
      count === 1
        ? filtered.find((r) => r.id === activeSelectedIds[0])?.title
        : null;

    Alert.alert(
      singleTitle ? `Delete "${singleTitle}"?` : `Delete ${count} recipes?`,
      'This removes them for everyone. Members who saved private copies will keep theirs.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: count === 1 ? 'Delete' : `Delete (${count})`,
          style: 'destructive',
          onPress: async () => {
            setBulkBusy(true);
            try {
              await deleteRecipes(activeSelectedIds);
              await qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes });
              exitSelection();
            } catch (err) {
              Alert.alert(
                'Error',
                err instanceof Error ? err.message : 'Could not delete recipes',
              );
            } finally {
              setBulkBusy(false);
            }
          },
        },
      ],
    );
  }, [activeSelectedIds, filtered, qc, exitSelection]);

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

  async function onRefresh() {
    setRefreshing(true);
    try {
      await runVisibilityCheck();
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }

  function renderCard({ item }: { item: RecipeSummary }) {
    const cover = item.cover_media_id ? signedUrls[item.cover_media_id] : undefined;
    const thumbUri = cover?.thumbUrl ?? cover?.url;
    const isSelectable = scope === 'mine';
    const isSelected = selectionActive && activeSelectedSet.has(item.id);

    return (
      <Pressable
        style={[styles.card, isSelected && styles.cardSelected]}
        delayLongPress={260}
        onLongPress={() => {
          if (isSelectable) startSelection(item.id);
        }}
        onPress={() => {
          if (selectionActive && isSelectable) {
            toggleSelected(item.id);
          } else {
            router.push(`/recipe/${item.id}`);
          }
        }}
        accessibilityState={
          selectionActive && isSelectable ? { selected: isSelected } : undefined
        }
      >
        <View style={styles.thumbWrap}>
          {thumbUri ? (
            <Image
              source={{ uri: thumbUri }}
              style={styles.thumb}
              contentFit="cover"
              cachePolicy="disk"
            />
          ) : (
            <View style={[styles.thumb, styles.thumbPlaceholder]}>
              <Ionicons
                name="restaurant-outline"
                size={26}
                color={colors.textMuted}
              />
            </View>
          )}

          {selectionActive && isSelectable ? (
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
        </View>

        <View style={styles.cardBody}>
          <View style={styles.cardTopRow}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.title}
            </Text>
            <DietBadge diet={item.diet} compact />
          </View>

          {scope === 'shared' ? (
            <Text style={styles.metaLine} numberOfLines={1}>
              By {item.owner_name}
              {item.group_names.length > 0
                ? ` · ${item.group_names.join(', ')}`
                : ''}
            </Text>
          ) : item.is_private ? (
            <Text style={styles.privateNote}>
              <Ionicons
                name="lock-closed-outline"
                size={12}
                color={colors.textMuted}
              />{' '}
              Private
              {item.copied_from_author
                ? ` · Copy from ${item.copied_from_author}`
                : ''}
            </Text>
          ) : null}

          {item.tags.length > 0 ? (
            <View style={styles.tagRow}>
              {item.tags.slice(0, 4).map((t) => (
                <View
                  key={t.id}
                  style={[
                    styles.tagPill,
                    {
                      borderColor: t.color,
                      backgroundColor: withAlpha(t.color, isDark ? '33' : '16'),
                    },
                  ]}
                >
                  {!t.emoji ? (
                    <View
                      style={[styles.tagDot, { backgroundColor: t.color }]}
                    />
                  ) : null}
                  <Text style={styles.tagPillText}>{formatTagLabel(t)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  }

  const activeGroupName =
    scope === 'shared' && selectedGroupId
      ? groups.find((g) => g.id === selectedGroupId)?.name ?? null
      : null;

  return (
    <View style={styles.container}>
      {/* Scope Switch */}
      <View style={styles.segmented}>
        <Pressable
          style={[styles.segBtn, scope === 'mine' && styles.segActive]}
          onPress={() => setScope('mine')}
        >
          <Text style={[styles.segText, scope === 'mine' && styles.segTextActive]}>
            My Recipes
          </Text>
        </Pressable>
        <Pressable
          style={[styles.segBtn, scope === 'shared' && styles.segActive]}
          onPress={() => setScope('shared')}
        >
          <Text style={[styles.segText, scope === 'shared' && styles.segTextActive]}>
            Shared with Me
          </Text>
        </Pressable>
      </View>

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
        <>
          {/* 75% Search Bar + 25% Filter Dropdown */}
          <View style={styles.searchFilterRow}>
            <View style={styles.searchWrap}>
              <Ionicons name="search-outline" size={18} color={colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search recipes, ingredients..."
                placeholderTextColor={colors.textMuted}
                value={search}
                onChangeText={setSearch}
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={6}>
                  <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>

            <Pressable
              style={[
                styles.filterDropdownBtn,
                activeFilterCount > 0 && styles.filterDropdownBtnActive,
              ]}
              onPress={() => setFilterOpen(true)}
              accessibilityLabel="Open category and diet filters"
            >
              <Text
                style={[
                  styles.filterDropdownText,
                  activeFilterCount > 0 && styles.filterDropdownTextActive,
                ]}
                numberOfLines={1}
              >
                {activeFilterCount > 0 ? `Filter (${activeFilterCount})` : 'Filter'}
              </Text>
              <Ionicons
                name="chevron-down"
                size={15}
                color={activeFilterCount > 0 ? colors.primaryDark : colors.textMuted}
              />
            </Pressable>
          </View>

          {/* Active Filter Summary Strip (only shown when filters are applied) */}
          {activeFilterCount > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={styles.activeFiltersRow}
            >
              {selectedDiets.map((d) => (
                <Pressable
                  key={d}
                  onPress={() => toggleDiet(d)}
                  style={styles.activeChip}
                >
                  <Text style={styles.activeChipText}>{formatDietLabel(d)}</Text>
                  <Ionicons name="close" size={13} color={colors.primaryDark} />
                </Pressable>
              ))}
              {selectedTags.map((tagName) => {
                const meta = categoryLookup.get(tagName.toLowerCase());
                const label = meta ? formatTagLabel(meta) : tagName;
                return (
                  <Pressable
                    key={tagName}
                    onPress={() => toggleTag(tagName)}
                    style={styles.activeChip}
                  >
                    <Text style={styles.activeChipText}>{label}</Text>
                    <Ionicons name="close" size={13} color={colors.primaryDark} />
                  </Pressable>
                );
              })}
              {activeGroupName ? (
                <Pressable
                  onPress={() => setSelectedGroupId(null)}
                  style={styles.activeChip}
                >
                  <Text style={styles.activeChipText}>{activeGroupName}</Text>
                  <Ionicons name="close" size={13} color={colors.primaryDark} />
                </Pressable>
              ) : null}
              <Pressable onPress={clearAllFilters} style={styles.clearChipsBtn}>
                <Text style={styles.clearChipsText}>Clear</Text>
              </Pressable>
            </ScrollView>
          ) : null}
        </>
      )}

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderCard}
        extraData={{ selectionActive, selectedIds }}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="book-outline" size={40} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>
              {activeFilterCount > 0 || search.trim()
                ? 'No matching recipes'
                : scope === 'mine'
                  ? 'No recipes yet'
                  : 'Nothing shared yet'}
            </Text>
            <Text style={styles.emptyText}>
              {activeFilterCount > 0 || search.trim()
                ? 'Try clearing your search or category filter.'
                : scope === 'mine'
                  ? 'Tap + to add your first recipe with photos, videos, and custom sections.'
                  : 'Join a family or friends group to see shared recipes automatically.'}
            </Text>
          </View>
        }
      />

      {!selectionActive ? (
        <Pressable
          style={styles.fab}
          onPress={() => router.push('/recipe/edit/new')}
          accessibilityLabel="Create new recipe"
        >
          <Ionicons name="add" size={28} color="#FFFFFF" />
        </Pressable>
      ) : null}

      <FilterDropdownModal
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        scope={scope}
        availableCategories={availableCategories}
        selectedTags={selectedTags}
        onToggleTag={toggleTag}
        tagMatchMode={tagMatchMode}
        onToggleMatchMode={() =>
          setTagMatchMode((m) => (m === 'any' ? 'all' : 'any'))
        }
        selectedDiets={selectedDiets}
        onToggleDiet={toggleDiet}
        groups={groups}
        selectedGroupId={selectedGroupId}
        onSelectGroup={setSelectedGroupId}
        onClearAll={clearAllFilters}
        resultCount={filtered.length}
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    segmented: {
      flexDirection: 'row',
      marginHorizontal: 16,
      marginTop: 12,
      backgroundColor: colors.surfaceAlt,
      borderRadius: 12,
      padding: 3,
    },
    segBtn: {
      flex: 1,
      paddingVertical: 9,
      borderRadius: 10,
      alignItems: 'center',
    },
    segActive: {
      backgroundColor: colors.surface,
    },
    segText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textMuted,
    },
    segTextActive: {
      color: colors.text,
      fontWeight: '800',
    },
    searchFilterRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: 8,
      marginHorizontal: 16,
      marginTop: 10,
      marginBottom: 4,
    },
    searchWrap: {
      flex: 3,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    searchInput: {
      flex: 1,
      paddingVertical: 10,
      fontSize: 14,
      color: colors.text,
    },
    filterDropdownBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingHorizontal: 8,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterDropdownBtnActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    filterDropdownText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    filterDropdownTextActive: {
      color: colors.primaryDark,
    },
    activeFiltersRow: {
      gap: 6,
      paddingHorizontal: 16,
      paddingVertical: 6,
      alignItems: 'center',
    },
    activeChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    activeChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.primaryDark,
    },
    clearChipsBtn: {
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    clearChipsText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    listContent: {
      padding: 16,
      paddingTop: 10,
      paddingBottom: 96,
      gap: 12,
    },
    card: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    cardSelected: {
      borderColor: colors.primary,
      borderWidth: 1.5,
      backgroundColor: colors.primarySoft,
    },
    thumbWrap: {
      position: 'relative',
    },
    thumb: {
      width: 96,
      height: 96,
    },
    thumbPlaceholder: {
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkBadge: {
      position: 'absolute',
      top: 8,
      left: 8,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkBadgeSelected: {
      backgroundColor: colors.primary,
      borderColor: '#FFFFFF',
    },
    cardBody: {
      flex: 1,
      padding: 12,
      gap: 5,
      justifyContent: 'center',
    },
    cardTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    cardTitle: {
      flex: 1,
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    metaLine: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '600',
    },
    privateNote: {
      fontSize: 12,
      color: colors.textMuted,
    },
    tagRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 5,
      marginTop: 2,
    },
    tagPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    tagDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    tagPillText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.text,
    },
    empty: {
      alignItems: 'center',
      paddingVertical: 56,
      paddingHorizontal: 28,
      gap: 8,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
    },
    emptyText: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
    },
    fab: {
      position: 'absolute',
      right: 20,
      bottom: 22,
      width: 58,
      height: 58,
      borderRadius: 29,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 4,
    },
  });
