import React, { useMemo, useState } from 'react';
import {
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
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { fetchAllVisibleRecipes } from '@/services/recipeService';
import { fetchMyGroups } from '@/services/groupService';
import { getSignedMediaUrls } from '@/services/mediaService';
import {
  filterRecipes,
  uniqueTagNames,
  type LibraryScope,
  type TagMatchMode,
} from '@/services/recipeFilter';
import { QUERY_KEYS, runVisibilityCheck } from '@/services/syncService';
import { DietBadge } from '@/components/DietBadge';
import { TagChips } from '@/components/TagChips';
import { DIET_LABELS, type Diet, type RecipeSummary } from '@/types/domain';
import { colors, getDietPalette } from '@/lib/theme';

const ALL_DIETS: Diet[] = ['veg', 'egg', 'non_veg'];

export default function LibraryScreen() {
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';

  const [scope, setScope] = useState<LibraryScope>('mine');
  const [selectedDiets, setSelectedDiets] = useState<Diet[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagMatchMode, setTagMatchMode] = useState<TagMatchMode>('any');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const { data: recipes = [], refetch } = useQuery({
    queryKey: QUERY_KEYS.recipes,
    queryFn: () => fetchAllVisibleRecipes(userId),
    enabled: Boolean(userId),
  });

  const { data: groups = [] } = useQuery({
    queryKey: QUERY_KEYS.groups,
    queryFn: () => fetchMyGroups(userId),
    enabled: Boolean(userId),
  });

  const availableTagNames = useMemo(() => uniqueTagNames(recipes), [recipes]);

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
    [recipes, userId, scope, selectedDiets, selectedTags, tagMatchMode, search, selectedGroupId],
  );

  const coverIds = useMemo(
    () => filtered.map((r) => r.cover_media_id).filter((id): id is string => Boolean(id)),
    [filtered],
  );

  const { data: signedUrls = {} } = useQuery({
    queryKey: QUERY_KEYS.mediaUrls(coverIds),
    queryFn: () => getSignedMediaUrls(coverIds),
    enabled: coverIds.length > 0,
    staleTime: 1000 * 60 * 30,
  });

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

    return (
      <Pressable
        style={styles.card}
        onPress={() => router.push(`/recipe/${item.id}`)}
      >
        {thumbUri ? (
          <Image
            source={{ uri: thumbUri }}
            style={styles.thumb}
            contentFit="cover"
            cachePolicy="disk"
          />
        ) : (
          <View style={[styles.thumb, styles.thumbPlaceholder]}>
            <Ionicons name="restaurant-outline" size={26} color={colors.textMuted} />
          </View>
        )}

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
              {item.group_names.length > 0 ? ` · ${item.group_names.join(', ')}` : ''}
            </Text>
          ) : item.is_private ? (
            <Text style={styles.privateNote}>
              <Ionicons name="lock-closed-outline" size={12} color={colors.textMuted} /> Private
              {item.copied_from_author ? ` · Copy from ${item.copied_from_author}` : ''}
            </Text>
          ) : null}

          {item.tags.length > 0 ? (
            <View style={styles.tagRow}>
              {item.tags.slice(0, 4).map((t) => (
                <View key={t.id} style={[styles.tagPill, { borderColor: t.color }]}>
                  <Text style={[styles.tagPillText, { color: t.color }]}>{t.name}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  }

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

      {/* Search */}
      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={18} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search titles, ingredients, or steps..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
        {search ? (
          <Pressable onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {/* Diet Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ maxHeight: 40 }}
        contentContainerStyle={styles.filterRow}
      >
        {ALL_DIETS.map((d) => {
          const active = selectedDiets.includes(d);
          const palette = getDietPalette(d);
          return (
            <Pressable
              key={d}
              onPress={() => toggleDiet(d)}
              style={[
                styles.dietChip,
                active && { backgroundColor: palette.bg, borderColor: palette.fg },
              ]}
            >
              <View style={[styles.dietDot, { backgroundColor: palette.fg }]} />
              <Text style={[styles.dietChipText, active && { color: palette.fg }]}>
                {DIET_LABELS[d]}
              </Text>
            </Pressable>
          );
        })}

        {scope === 'shared' &&
          groups.map((g) => {
            const active = selectedGroupId === g.id;
            return (
              <Pressable
                key={g.id}
                onPress={() => setSelectedGroupId(active ? null : g.id)}
                style={[styles.dietChip, active && styles.groupChipActive]}
              >
                <Text style={[styles.dietChipText, active && { color: colors.info }]}>
                  {g.name}
                </Text>
              </Pressable>
            );
          })}
      </ScrollView>

      {/* Tag Chips */}
      <TagChips
        availableTags={availableTagNames}
        selectedTags={selectedTags}
        onToggleTag={toggleTag}
        matchMode={tagMatchMode}
        onToggleMatchMode={() =>
          setTagMatchMode((m) => (m === 'any' ? 'all' : 'any'))
        }
      />

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderCard}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="book-outline" size={40} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>
              {scope === 'mine' ? 'No recipes yet' : 'Nothing shared yet'}
            </Text>
            <Text style={styles.emptyText}>
              {scope === 'mine'
                ? 'Tap + to add your first recipe with photos, videos, and custom sections.'
                : 'Join a family or friends group to see shared recipes automatically.'}
            </Text>
          </View>
        }
      />

      <Pressable
        style={styles.fab}
        onPress={() => router.push('/recipe/edit/new')}
        accessibilityLabel="Create new recipe"
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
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
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 10,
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
  filterRow: {
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    alignItems: 'center',
  },
  dietChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  groupChipActive: {
    backgroundColor: colors.infoSoft,
    borderColor: colors.info,
  },
  dietDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  dietChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },
  listContent: {
    padding: 16,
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
  thumb: {
    width: 96,
    height: 96,
  },
  thumbPlaceholder: {
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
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
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  tagPillText: {
    fontSize: 11,
    fontWeight: '700',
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
