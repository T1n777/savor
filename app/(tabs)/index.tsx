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
import { M3ScreenHeader, M3SegmentedRow } from '@/components/M3Primitives';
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
import {
  getM3GroupRadius,
  useTheme,
  withAlpha,
  type ThemeColors,
} from '@/lib/theme';

const SCOPE_OPTIONS: Array<{ value: LibraryScope; label: string }> = [
  { value: 'mine', label: 'My Recipes' },
  { value: 'shared', label: 'Shared with Me' },
];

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

  const availableCategories = useMemo(() => {
    const scopedRecipes =
      scope === 'mine'
        ? recipes.filter((r) => r.owner_id === userId)
        : recipes.filter((r) => r.owner_id !== userId);
    return uniqueCategories(scopedRecipes, scope === 'mine' ? myTags : []);
  }, [recipes, myTags, scope, userId]);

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

  useEffect(() => {
    if (scope !== 'mine' && selectionActive) {
      exitSelection();
    }
  }, [scope, selectionActive, exitSelection]);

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

  function renderCard({ item, index }: { item: RecipeSummary; index: number }) {
    const cover = item.cover_media_id ? signedUrls[item.cover_media_id] : undefined;
    const thumbUri = cover?.thumbUrl ?? cover?.url;
    const isSelectable = scope === 'mine';
    const isSelected = selectionActive && activeSelectedSet.has(item.id);
    const groupRadii = getM3GroupRadius(index, filtered.length, 26, 6);

    return (
      <Pressable
        style={[styles.card, groupRadii, isSelected && styles.cardSelected]}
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
                size={24}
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
              {isSelected ? (
                <Ionicons
                  name="checkmark"
                  size={15}
                  color={colors.onPrimary}
                />
              ) : null}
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
          ) : item.description ? (
            <Text style={styles.metaLine} numberOfLines={1}>
              {item.description}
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
                      backgroundColor: withAlpha(t.color, isDark ? '38' : '22'),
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

  const headerSubtitle =
    scope === 'mine'
      ? `${filtered.length} ${filtered.length === 1 ? 'recipe' : 'recipes'} in your kitchen`
      : `${filtered.length} shared with you`;

  return (
    <View style={styles.container}>
      <M3ScreenHeader title="Savor" subtitle={headerSubtitle} />

      <M3SegmentedRow
        options={SCOPE_OPTIONS}
        value={scope}
        onChange={setScope}
        style={styles.segmented}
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
        <>
          {/* 75% Stadium Search Pill + 25% Stadium Filter Pill */}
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
                color={
                  activeFilterCount > 0 ? colors.onPrimary : colors.textMuted
                }
              />
            </Pressable>
          </View>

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
                  <Ionicons name="close" size={13} color={colors.onPrimarySoft} />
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
                    <Ionicons name="close" size={13} color={colors.onPrimarySoft} />
                  </Pressable>
                );
              })}
              {activeGroupName ? (
                <Pressable
                  onPress={() => setSelectedGroupId(null)}
                  style={styles.activeChip}
                >
                  <Text style={styles.activeChipText}>{activeGroupName}</Text>
                  <Ionicons name="close" size={13} color={colors.onPrimarySoft} />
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
            <View style={styles.emptyCircle}>
              <Ionicons name="book-outline" size={28} color={colors.textMuted} />
            </View>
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
          <Ionicons name="add" size={28} color={colors.onPrimary} />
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
      marginHorizontal: 18,
      marginTop: 4,
    },
    searchFilterRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: 8,
      marginHorizontal: 18,
      marginTop: 10,
      marginBottom: 4,
    },
    searchWrap: {
      flex: 3,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
      backgroundColor: colors.surface,
      borderRadius: 999,
    },
    searchInput: {
      flex: 1,
      paddingVertical: 11,
      fontSize: 14,
      color: colors.text,
    },
    filterDropdownBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingHorizontal: 10,
      backgroundColor: colors.surface,
      borderRadius: 999,
    },
    filterDropdownBtnActive: {
      backgroundColor: colors.primary,
    },
    filterDropdownText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    filterDropdownTextActive: {
      color: colors.onPrimary,
      fontWeight: '800',
    },
    activeFiltersRow: {
      gap: 6,
      paddingHorizontal: 18,
      paddingVertical: 6,
      alignItems: 'center',
    },
    activeChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.primarySoft,
    },
    activeChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.onPrimarySoft,
    },
    clearChipsBtn: {
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    clearChipsText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.danger,
    },
    listContent: {
      paddingHorizontal: 18,
      paddingTop: 10,
      paddingBottom: 104,
      gap: 3.5,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      padding: 12,
      gap: 14,
    },
    cardSelected: {
      backgroundColor: colors.surfaceAlt,
    },
    thumbWrap: {
      position: 'relative',
    },
    thumb: {
      width: 78,
      height: 78,
      borderRadius: 20,
    },
    thumbPlaceholder: {
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkBadge: {
      position: 'absolute',
      top: 6,
      left: 6,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.surfaceHighest,
      borderWidth: 1.5,
      borderColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkBadgeSelected: {
      backgroundColor: colors.primary,
    },
    cardBody: {
      flex: 1,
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
      fontSize: 17,
      fontWeight: '800',
      letterSpacing: -0.2,
      color: colors.text,
    },
    metaLine: {
      fontSize: 13,
      color: colors.textMuted,
    },
    privateNote: {
      fontSize: 12,
      color: colors.textMuted,
    },
    tagRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 2,
    },
    tagPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 3,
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
    fab: {
      position: 'absolute',
      right: 20,
      bottom: 20,
      width: 62,
      height: 62,
      borderRadius: 20,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 4,
    },
  });
