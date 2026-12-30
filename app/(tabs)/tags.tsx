import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import {
  createTag,
  deleteTag,
  fetchMyTags,
  fetchTagUsageCounts,
  updateTag,
} from '@/services/tagService';
import { QUERY_KEYS } from '@/services/syncService';
import { CategoryEditorModal } from '@/components/CategoryEditorModal';
import { M3HeroCard, M3ScreenHeader } from '@/components/M3Primitives';
import { TAG_COLOR_SWATCHES, type Tag } from '@/types/domain';
import {
  getM3GroupRadius,
  useTheme,
  withAlpha,
  type ThemeColors,
} from '@/lib/theme';

export default function CategoriesScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const qc = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);

  const { data: tags = [] } = useQuery({
    queryKey: QUERY_KEYS.tags,
    queryFn: () => fetchMyTags(userId),
    enabled: Boolean(userId),
  });

  const { data: counts = {} } = useQuery({
    queryKey: QUERY_KEYS.tagUsage,
    queryFn: () => fetchTagUsageCounts(userId),
    enabled: Boolean(userId),
  });

  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: QUERY_KEYS.tags }),
      qc.invalidateQueries({ queryKey: QUERY_KEYS.tagUsage }),
      qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes }),
    ]);
  }

  function confirmDelete(tag: Tag) {
    const usage = counts[tag.id] ?? 0;
    Alert.alert(
      `Delete "${tag.name}"?`,
      usage > 0
        ? `This category is currently used by ${usage} ${usage === 1 ? 'recipe' : 'recipes'}. Removing it may also hide recipes from category-filtered groups.`
        : 'This category is not used by any recipe yet.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteTag(tag.id);
            await refresh();
          },
        },
      ],
    );
  }

  return (
    <View style={styles.container}>
      <M3ScreenHeader
        title="Categories"
        subtitle={`${tags.length} ${tags.length === 1 ? 'category' : 'categories'} · emojis & custom shades`}
      />

      <FlatList
        data={tags}
        keyExtractor={(t) => t.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <M3HeroCard style={styles.heroSpacing}>
            <View style={{ gap: 4 }}>
              <Text style={styles.heroEyebrow}>CUSTOM PALETTE</Text>
              <Text style={styles.heroTitle}>Make your cookbook yours</Text>
              <Text style={styles.heroSubtitle}>
                Pair any emoji with a custom HSL shade for instant filtering and group sharing rules.
              </Text>
            </View>

            <Pressable
              style={styles.heroBtn}
              onPress={() => setCreateOpen(true)}
              accessibilityLabel="Create new category"
            >
              <Ionicons name="add" size={20} color="#FFFFFF" />
              <Text style={styles.heroBtnText}>New Category</Text>
            </Pressable>
          </M3HeroCard>
        }
        renderItem={({ item, index }) => {
          const usage = counts[item.id] ?? 0;
          const cleanEmoji = item.emoji?.trim();
          const groupRadii = getM3GroupRadius(index, tags.length, 26, 6);

          return (
            <Pressable
              style={[styles.card, groupRadii]}
              onPress={() => setEditingTag(item)}
            >
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: withAlpha(
                      item.color,
                      isDark ? '3D' : '24',
                    ),
                  },
                ]}
              >
                {cleanEmoji ? (
                  <Text style={styles.emoji}>{cleanEmoji}</Text>
                ) : (
                  <View
                    style={[styles.colorCircle, { backgroundColor: item.color }]}
                  />
                )}
              </View>

              <View style={styles.cardBody}>
                <View style={styles.nameRow}>
                  <Text style={styles.tagName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {item.is_default ? (
                    <View style={styles.defaultBadge}>
                      <Text style={styles.defaultBadgeText}>Default</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.metaRow}>
                  <View
                    style={[styles.smallDot, { backgroundColor: item.color }]}
                  />
                  <Text style={styles.colorHexText}>
                    {item.color.toUpperCase()}
                  </Text>
                  <Text style={styles.usage}>
                    · {usage} {usage === 1 ? 'recipe' : 'recipes'}
                  </Text>
                </View>
              </View>

              <View style={styles.actionBtns}>
                <Pressable
                  style={styles.iconActionBtn}
                  onPress={() => setEditingTag(item)}
                  hitSlop={6}
                  accessibilityLabel={`Edit ${item.name}`}
                >
                  <Ionicons
                    name="color-palette-outline"
                    size={18}
                    color={colors.text}
                  />
                </Pressable>
                <Pressable
                  style={[styles.iconActionBtn, styles.deleteActionBtn]}
                  onPress={() => confirmDelete(item)}
                  hitSlop={6}
                  accessibilityLabel={`Delete ${item.name}`}
                >
                  <Ionicons
                    name="trash-outline"
                    size={17}
                    color={colors.danger}
                  />
                </Pressable>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons
              name="pricetags-outline"
              size={36}
              color={colors.textMuted}
            />
            <Text style={styles.emptyTitle}>No categories yet</Text>
            <Text style={styles.emptyText}>
              Tap New Category above to add custom emojis and colors.
            </Text>
          </View>
        }
      />

      <CategoryEditorModal
        visible={createOpen}
        title="New Category"
        submitLabel="Create Category"
        initialColor={
          TAG_COLOR_SWATCHES[tags.length % TAG_COLOR_SWATCHES.length]
        }
        onClose={() => setCreateOpen(false)}
        onSave={async ({ name, color, emoji }) => {
          await createTag(userId, name, color, emoji);
          await refresh();
          setCreateOpen(false);
        }}
      />

      <CategoryEditorModal
        visible={Boolean(editingTag)}
        title="Edit Category"
        submitLabel="Save Changes"
        initialName={editingTag?.name ?? ''}
        initialColor={editingTag?.color ?? TAG_COLOR_SWATCHES[0]}
        initialEmoji={editingTag?.emoji ?? null}
        onClose={() => setEditingTag(null)}
        onSave={async ({ name, color, emoji }) => {
          if (!editingTag) return;
          await updateTag(editingTag.id, { name, color, emoji });
          await refresh();
          setEditingTag(null);
        }}
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    heroSpacing: {
      marginBottom: 14,
    },
    heroEyebrow: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.1,
      color: colors.heroMuted,
    },
    heroTitle: {
      fontSize: 24,
      fontWeight: '800',
      letterSpacing: -0.5,
      color: colors.heroText,
    },
    heroSubtitle: {
      fontSize: 13,
      fontStyle: 'italic',
      color: colors.heroMuted,
      lineHeight: 19,
    },
    heroBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: '#141418',
      borderRadius: 999,
      paddingVertical: 14,
    },
    heroBtnText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '800',
    },
    list: {
      paddingHorizontal: 18,
      paddingTop: 4,
      paddingBottom: 36,
      gap: 3.5,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    iconBox: {
      width: 46,
      height: 46,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emoji: {
      fontSize: 22,
    },
    colorCircle: {
      width: 18,
      height: 18,
      borderRadius: 9,
    },
    cardBody: {
      flex: 1,
      gap: 4,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    tagName: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
      flexShrink: 1,
    },
    defaultBadge: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 2,
    },
    defaultBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.textMuted,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    smallDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    colorHexText: {
      fontSize: 11,
      fontFamily: 'monospace',
      fontWeight: '700',
      color: colors.textMuted,
    },
    usage: {
      fontSize: 12,
      color: colors.textMuted,
    },
    actionBtns: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    iconActionBtn: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deleteActionBtn: {
      backgroundColor: colors.dangerSoft,
    },
    empty: {
      alignItems: 'center',
      paddingVertical: 48,
      paddingHorizontal: 28,
      gap: 8,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
    },
    emptyText: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 19,
    },
  });
