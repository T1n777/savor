import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { copyRecipe, deleteRecipe, fetchRecipeDetail } from '@/services/recipeService';
import { createTag, fetchMyTags } from '@/services/tagService';
import { getSignedMediaUrls } from '@/services/mediaService';
import { QUERY_KEYS } from '@/services/syncService';
import { DietBadge } from '@/components/DietBadge';
import { MediaCarousel } from '@/components/MediaCarousel';
import { CookingModeModal } from '@/components/CookingModeModal';
import { M3ScreenHeader, type M3HeaderAction } from '@/components/M3Primitives';
import {
  formatIngredientLine,
  formatTagLabel,
  type IngredientItem,
  type StepItem,
  type Tag,
  type TextItem,
} from '@/types/domain';
import {
  getM3GroupRadius,
  useTheme,
  withAlpha,
  type ThemeColors,
} from '@/lib/theme';

export default function RecipeDetailScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const qc = useQueryClient();

  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [cookingOpen, setCookingOpen] = useState(false);
  const [copying, setCopying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [importingTagId, setImportingTagId] = useState<string | null>(null);

  const { data: recipe, isLoading, error } = useQuery({
    queryKey: QUERY_KEYS.recipeDetail(id ?? ''),
    queryFn: () => fetchRecipeDetail(id!, userId),
    enabled: Boolean(id && userId),
  });

  const { data: myTags = [] } = useQuery({
    queryKey: QUERY_KEYS.tags,
    queryFn: () => fetchMyTags(userId),
    enabled: Boolean(userId),
  });

  const myTagNamesLower = useMemo(
    () => new Set(myTags.map((t) => t.name.trim().toLowerCase())),
    [myTags],
  );

  const readyMediaIds = useMemo(
    () =>
      (recipe?.media ?? [])
        .filter((m) => m.status === 'ready')
        .map((m) => m.id),
    [recipe?.media],
  );

  const { data: signedUrls = {} } = useQuery({
    queryKey: QUERY_KEYS.mediaUrls(readyMediaIds),
    queryFn: () => getSignedMediaUrls(readyMediaIds),
    enabled: readyMediaIds.length > 0,
    staleTime: 1000 * 60 * 30,
  });

  async function handleSaveCopy() {
    if (!recipe) return;
    setCopying(true);
    try {
      const copyId = await copyRecipe(recipe.id);
      await Promise.all([
        qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes }),
        qc.invalidateQueries({ queryKey: QUERY_KEYS.tags }),
        qc.invalidateQueries({ queryKey: QUERY_KEYS.tagUsage }),
      ]);
      Alert.alert(
        'Saved Private Copy',
        'This copy is private and editable only by you. Any new categories on it were added to your Categories tab.',
        [{ text: 'OK', onPress: () => router.replace(`/recipe/${copyId}`) }],
      );
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not save copy');
    } finally {
      setCopying(false);
    }
  }

  function handleImportCategory(tag: Tag) {
    if (!userId) return;
    Alert.alert(
      `Add "${formatTagLabel(tag)}" to your Categories?`,
      'Copies its name, emoji, and custom color into your own Categories tab.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Add Category',
          onPress: async () => {
            setImportingTagId(tag.id);
            try {
              await createTag(userId, tag.name, tag.color, tag.emoji ?? null);
              await Promise.all([
                qc.invalidateQueries({ queryKey: QUERY_KEYS.tags }),
                qc.invalidateQueries({ queryKey: QUERY_KEYS.tagUsage }),
              ]);
            } catch (err) {
              Alert.alert(
                'Error',
                err instanceof Error ? err.message : 'Could not add category',
              );
            } finally {
              setImportingTagId(null);
            }
          },
        },
      ],
    );
  }

  function handleDeleteRecipe() {
    if (!recipe) return;
    Alert.alert(
      `Delete "${recipe.title}"?`,
      'This removes it for everyone. Members who saved a private copy will keep theirs.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteRecipe(recipe.id);
              await qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes });
              router.replace('/(tabs)');
            } catch (err) {
              Alert.alert(
                'Error',
                err instanceof Error ? err.message : 'Could not delete recipe',
              );
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  if (isLoading) {
    return (
      <View style={styles.container}>
        <M3ScreenHeader title="Recipe" onBack={() => router.back()} compact />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </View>
    );
  }

  if (error || !recipe) {
    return (
      <View style={styles.container}>
        <M3ScreenHeader title="Recipe" onBack={() => router.back()} compact />
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={38} color={colors.danger} />
          <Text style={styles.errorText}>
            {error instanceof Error
              ? error.message
              : 'Recipe unavailable or no longer shared.'}
          </Text>
        </View>
      </View>
    );
  }

  const isOwner = recipe.owner_id === userId;
  const mediaById = new Map(recipe.media.map((m) => [m.id, m]));

  const headerActions: M3HeaderAction[] = [];
  if (recipe.can_edit) {
    headerActions.push({
      icon: 'pencil-outline',
      label: 'Edit recipe',
      onPress: () => router.push(`/recipe/edit/${recipe.id}`),
    });
  }
  if (isOwner) {
    headerActions.push({
      icon: 'time-outline',
      label: 'Revision history',
      onPress: () => router.push(`/recipe/history/${recipe.id}`),
    });
    headerActions.push({
      icon: 'trash-outline',
      label: 'Delete recipe',
      destructive: true,
      onPress: handleDeleteRecipe,
    });
  }

  const subtitleParts = [
    `By ${recipe.owner_name}`,
    recipe.last_edited_by_name && recipe.version > 1
      ? `Edited by ${recipe.last_edited_by_name}`
      : null,
    recipe.is_private ? 'Private' : null,
    recipe.edit_locked && !recipe.is_private ? 'Locked' : null,
  ].filter(Boolean);

  const metaStats = [
    recipe.servings
      ? { icon: 'people-outline' as const, label: 'SERVINGS', value: `${recipe.servings}` }
      : null,
    recipe.prep_minutes !== null
      ? { icon: 'cut-outline' as const, label: 'PREP', value: `${recipe.prep_minutes}m` }
      : null,
    recipe.cook_minutes !== null
      ? { icon: 'flame-outline' as const, label: 'COOK', value: `${recipe.cook_minutes}m` }
      : null,
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <View style={styles.container}>
      <M3ScreenHeader
        title={recipe.title}
        subtitle={subtitleParts.join(' · ')}
        onBack={() => router.back()}
        actions={headerActions}
        compact
      />

      <ScrollView contentContainerStyle={styles.content}>
        <MediaCarousel media={recipe.media} signedUrls={signedUrls} />

        <View style={styles.body}>
          {/* Diet + Categories row */}
          <View style={styles.badgeRow}>
            <DietBadge diet={recipe.diet} />
            {recipe.tags.map((t) => {
              const canImport =
                !isOwner && !myTagNamesLower.has(t.name.trim().toLowerCase());
              const pillStyle = [
                styles.tagPill,
                {
                  backgroundColor: withAlpha(t.color, isDark ? '3D' : '22'),
                },
              ];

              if (canImport) {
                return (
                  <Pressable
                    key={t.id}
                    disabled={importingTagId === t.id}
                    onPress={() => handleImportCategory(t)}
                    style={pillStyle}
                    accessibilityLabel={`Add ${t.name} to your categories`}
                  >
                    {!t.emoji ? (
                      <View style={[styles.tagDot, { backgroundColor: t.color }]} />
                    ) : null}
                    <Text style={styles.tagPillText}>{formatTagLabel(t)}</Text>
                    <Ionicons
                      name="add-circle-outline"
                      size={14}
                      color={colors.text}
                    />
                  </Pressable>
                );
              }

              return (
                <View key={t.id} style={pillStyle}>
                  {!t.emoji ? (
                    <View style={[styles.tagDot, { backgroundColor: t.color }]} />
                  ) : null}
                  <Text style={styles.tagPillText}>{formatTagLabel(t)}</Text>
                </View>
              );
            })}
          </View>

          {!isOwner &&
          recipe.tags.some(
            (t) => !myTagNamesLower.has(t.name.trim().toLowerCase()),
          ) ? (
            <Text style={styles.importHint}>
              Tap a category with + to add it to your own Categories.
            </Text>
          ) : null}

          {recipe.copied_from_author ? (
            <View style={styles.copyBanner}>
              <Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} />
              <Text style={styles.copyBannerText}>
                Private copy · Originally by {recipe.copied_from_author}
              </Text>
            </View>
          ) : null}

          {recipe.description ? (
            <Text style={styles.description}>{recipe.description}</Text>
          ) : null}

          {/* Bento Stats Row (ii-tools tile style) */}
          {metaStats.length > 0 ? (
            <View style={styles.statsRow}>
              {metaStats.map((stat) => (
                <View key={stat.label} style={styles.statTile}>
                  <Ionicons name={stat.icon} size={18} color={colors.textMuted} />
                  <Text style={styles.statValue}>{stat.value}</Text>
                  <Text style={styles.statLabel}>{stat.label}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Primary Actions */}
          <View style={styles.actions}>
            <Pressable style={styles.cookBtn} onPress={() => setCookingOpen(true)}>
              <Ionicons name="flame" size={18} color={colors.onPrimary} />
              <Text style={styles.cookBtnText}>Cooking Mode</Text>
            </Pressable>

            {!isOwner ? (
              <Pressable
                style={styles.dashedBtn}
                disabled={copying}
                onPress={() => void handleSaveCopy()}
              >
                <Ionicons name="copy-outline" size={17} color={colors.text} />
                <Text style={styles.dashedBtnText}>
                  {copying ? 'Saving…' : 'Save Copy'}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {deleting ? (
            <Text style={styles.deletingText}>Deleting recipe…</Text>
          ) : null}

          {/* Dynamic Sections as M3 Connected Tile Stacks */}
          {recipe.sections.map((section) => (
            <View key={section.id} style={styles.sectionBlock}>
              <Text style={styles.sectionTitle}>{section.title}</Text>

              {section.kind === 'ingredients' ? (
                <View style={styles.stackGroup}>
                  {(section.items as IngredientItem[]).map((item, idx) => {
                    const key = `${section.id}-${idx}`;
                    const isChecked = Boolean(checked[key]);
                    return (
                      <Pressable
                        key={key}
                        onPress={() =>
                          setChecked((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                        style={[
                          styles.ingredientTile,
                          getM3GroupRadius(idx, section.items.length, 26, 6),
                          isChecked && styles.ingredientTileChecked,
                        ]}
                      >
                        <View
                          style={[
                            styles.checkCircle,
                            isChecked && styles.checkCircleActive,
                          ]}
                        >
                          {isChecked ? (
                            <Ionicons
                              name="checkmark"
                              size={15}
                              color={colors.onPrimary}
                            />
                          ) : null}
                        </View>
                        <Text
                          style={[styles.itemText, isChecked && styles.checkedText]}
                        >
                          {formatIngredientLine(item)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {section.kind === 'steps' ? (
                <View style={styles.stackGroup}>
                  {(section.items as StepItem[]).map((step, idx) => (
                    <View
                      key={`${section.id}-${idx}`}
                      style={[
                        styles.stepTile,
                        getM3GroupRadius(idx, section.items.length, 26, 6),
                      ]}
                    >
                      <View style={styles.stepHeader}>
                        <View style={styles.stepNumPill}>
                          <Text style={styles.stepNum}>Step {idx + 1}</Text>
                        </View>
                        {step.timer_sec && step.timer_sec > 0 ? (
                          <View style={styles.timerChip}>
                            <Ionicons
                              name="timer-outline"
                              size={13}
                              color={colors.onPrimarySoft}
                            />
                            <Text style={styles.timerChipText}>
                              {Math.round(step.timer_sec / 60)} min
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.itemText}>{step.text}</Text>
                      {step.media_ids && step.media_ids.length > 0 ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                          <View style={styles.stepMediaRow}>
                            {step.media_ids.map((mid) => {
                              const media = mediaById.get(mid);
                              const signed = signedUrls[mid];
                              const thumb = signed?.thumbUrl ?? signed?.url;
                              if (!media || !thumb) return null;
                              return (
                                <View key={mid} style={styles.stepThumbWrap}>
                                  <Image
                                    source={{ uri: thumb }}
                                    style={styles.stepThumb}
                                    contentFit="cover"
                                  />
                                  {media.type === 'video' ? (
                                    <Ionicons
                                      name="play-circle"
                                      size={22}
                                      color="#FFFFFF"
                                      style={styles.stepPlayIcon}
                                    />
                                  ) : null}
                                </View>
                              );
                            })}
                          </View>
                        </ScrollView>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}

              {section.kind === 'text' ? (
                <View style={styles.stackGroup}>
                  {(section.items as TextItem[]).map((t, idx) => (
                    <View
                      key={`${section.id}-${idx}`}
                      style={[
                        styles.stepTile,
                        getM3GroupRadius(idx, section.items.length, 26, 6),
                      ]}
                    >
                      <Text style={styles.itemText}>{t.text}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </ScrollView>

      <CookingModeModal
        visible={cookingOpen}
        recipe={recipe}
        onClose={() => setCookingOpen(false)}
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { paddingTop: 4, paddingBottom: 56 },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      gap: 12,
    },
    errorText: { fontSize: 15, color: colors.danger, textAlign: 'center' },
    body: { paddingHorizontal: 18, paddingTop: 16, gap: 16 },
    badgeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
    },
    tagPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 5,
    },
    tagDot: { width: 7, height: 7, borderRadius: 4 },
    tagPillText: { fontSize: 12, fontWeight: '700', color: colors.text },
    importHint: {
      fontSize: 12,
      fontStyle: 'italic',
      color: colors.textMuted,
      marginTop: -8,
    },
    copyBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      backgroundColor: colors.surface,
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 999,
      alignSelf: 'flex-start',
    },
    copyBannerText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
    description: {
      fontSize: 15,
      color: colors.textMuted,
      lineHeight: 23,
    },
    statsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    statTile: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 22,
      paddingVertical: 14,
      paddingHorizontal: 12,
      alignItems: 'flex-start',
      gap: 4,
    },
    statValue: {
      fontSize: 22,
      fontWeight: '800',
      letterSpacing: -0.5,
      color: colors.text,
      marginTop: 2,
    },
    statLabel: {
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.9,
      color: colors.textMuted,
    },
    actions: { flexDirection: 'row', gap: 10 },
    cookBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.primary,
      paddingVertical: 15,
      borderRadius: 999,
    },
    cookBtnText: { color: colors.onPrimary, fontWeight: '800', fontSize: 15 },
    dashedBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 15,
      borderRadius: 999,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.border,
    },
    dashedBtnText: { color: colors.text, fontWeight: '700', fontSize: 14 },
    deletingText: {
      fontSize: 13,
      color: colors.danger,
      fontWeight: '700',
      textAlign: 'center',
    },
    sectionBlock: {
      gap: 10,
      marginTop: 4,
    },
    sectionTitle: {
      fontSize: 22,
      fontWeight: '800',
      letterSpacing: -0.4,
      color: colors.text,
      paddingHorizontal: 4,
    },
    stackGroup: {
      gap: 3.5,
    },
    ingredientTile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    ingredientTileChecked: {
      backgroundColor: colors.surfaceLow,
    },
    checkCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkCircleActive: {
      backgroundColor: colors.primary,
    },
    stepTile: {
      backgroundColor: colors.surface,
      padding: 16,
      gap: 8,
    },
    stepHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    stepNumPill: {
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: 11,
      paddingVertical: 4,
      borderRadius: 999,
    },
    stepNum: { fontSize: 12, fontWeight: '800', color: colors.text },
    timerChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    timerChipText: { fontSize: 11, fontWeight: '700', color: colors.onPrimarySoft },
    itemText: { flex: 1, fontSize: 15, lineHeight: 23, color: colors.text },
    checkedText: { textDecorationLine: 'line-through', color: colors.textMuted },
    stepMediaRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
    stepThumbWrap: { position: 'relative', borderRadius: 16, overflow: 'hidden' },
    stepThumb: { width: 92, height: 68 },
    stepPlayIcon: { position: 'absolute', top: 23, left: 35 },
  });
