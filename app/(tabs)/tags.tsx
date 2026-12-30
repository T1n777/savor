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
import { TAG_COLOR_SWATCHES, type Tag } from '@/types/domain';
import { useTheme, withAlpha, type ThemeColors } from '@/lib/theme';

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
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.heroTitle}>Recipe Categories</Text>
            <Text style={styles.heroSubtitle}>
              Personalize each category with any emoji and custom color shade.
            </Text>
          </View>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{tags.length}</Text>
          </View>
        </View>

        <Pressable
          style={styles.newBtn}
          onPress={() => setCreateOpen(true)}
          accessibilityLabel="Create new category"
        >
          <Ionicons name="add-circle-outline" size={20} color="#FFFFFF" />
          <Text style={styles.newBtnText}>New Category</Text>
        </Pressable>
      </View>

      <FlatList
        data={tags}
        keyExtractor={(t) => t.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const usage = counts[item.id] ?? 0;
          const cleanEmoji = item.emoji?.trim();
          return (
            <Pressable
              style={styles.card}
              onPress={() => setEditingTag(item)}
            >
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: withAlpha(
                      item.color,
                      isDark ? '38' : '1E',
                    ),
                    borderColor: withAlpha(item.color, '80'),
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
                  <View style={styles.colorTag}>
                    <View
                      style={[styles.smallDot, { backgroundColor: item.color }]}
                    />
                    <Text style={styles.colorHexText}>
                      {item.color.toUpperCase()}
                    </Text>
                  </View>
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
                    color={colors.primaryDark}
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
                    size={18}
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
              size={40}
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
    heroCard: {
      margin: 16,
      marginBottom: 8,
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 12,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
    },
    heroTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
    },
    heroSubtitle: {
      fontSize: 13,
      color: colors.textMuted,
      lineHeight: 18,
    },
    countBadge: {
      backgroundColor: colors.primarySoft,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 4,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    countBadgeText: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.primaryDark,
    },
    newBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 12,
    },
    newBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },
    list: {
      padding: 16,
      paddingTop: 8,
      paddingBottom: 32,
      gap: 10,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 13,
    },
    iconBox: {
      width: 46,
      height: 46,
      borderRadius: 14,
      borderWidth: 1,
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
      paddingHorizontal: 8,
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
    colorTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.bg,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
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
      fontWeight: '600',
    },
    actionBtns: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    iconActionBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: colors.primarySoft,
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
