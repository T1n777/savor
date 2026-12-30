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
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { copyRecipe, deleteRecipe, fetchRecipeDetail } from '@/services/recipeService';
import { getSignedMediaUrls } from '@/services/mediaService';
import { QUERY_KEYS } from '@/services/syncService';
import { DietBadge } from '@/components/DietBadge';
import { MediaCarousel } from '@/components/MediaCarousel';
import { CookingModeModal } from '@/components/CookingModeModal';
import {
  formatTagLabel,
  type IngredientItem,
  type StepItem,
  type TextItem,
} from '@/types/domain';
import { useTheme, withAlpha, type ThemeColors } from '@/lib/theme';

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

  const { data: recipe, isLoading, error } = useQuery({
    queryKey: QUERY_KEYS.recipeDetail(id ?? ''),
    queryFn: () => fetchRecipeDetail(id!, userId),
    enabled: Boolean(id && userId),
  });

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
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes });
      Alert.alert('Saved Private Copy', 'This copy is private and editable only by you.', [
        { text: 'OK', onPress: () => router.replace(`/recipe/${copyId}`) },
      ]);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not save copy');
    } finally {
      setCopying(false);
    }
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
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not delete recipe');
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error || !recipe) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={38} color={colors.danger} />
        <Text style={styles.errorText}>
          {error instanceof Error ? error.message : 'Recipe unavailable or no longer shared.'}
        </Text>
      </View>
    );
  }

  const isOwner = recipe.owner_id === userId;
  const mediaById = new Map(recipe.media.map((m) => [m.id, m]));

  return (
    <>
      <Stack.Screen options={{ title: recipe.title }} />
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <MediaCarousel media={recipe.media} signedUrls={signedUrls} />

        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{recipe.title}</Text>
            <DietBadge diet={recipe.diet} />
          </View>

          {recipe.copied_from_author ? (
            <View style={styles.copyBanner}>
              <Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} />
              <Text style={styles.copyBannerText}>
                Private copy · Originally by {recipe.copied_from_author}
              </Text>
            </View>
          ) : null}

          <Text style={styles.attribution}>
            By {recipe.owner_name}
            {recipe.last_edited_by_name && recipe.version > 1
              ? ` · Last edited by ${recipe.last_edited_by_name}`
              : ''}
            {recipe.is_private ? ' · Private' : ''}
            {recipe.edit_locked && !recipe.is_private ? ' · Locked' : ''}
          </Text>

          {recipe.description ? (
            <Text style={styles.description}>{recipe.description}</Text>
          ) : null}

          {(recipe.servings || recipe.prep_minutes || recipe.cook_minutes) ? (
            <View style={styles.metaBar}>
              {recipe.servings ? (
                <View style={styles.metaItem}>
                  <Ionicons name="people-outline" size={16} color={colors.primary} />
                  <Text style={styles.metaValue}>{recipe.servings} servings</Text>
                </View>
              ) : null}
              {recipe.prep_minutes !== null ? (
                <View style={styles.metaItem}>
                  <Ionicons name="cut-outline" size={16} color={colors.primary} />
                  <Text style={styles.metaValue}>{recipe.prep_minutes}m prep</Text>
                </View>
              ) : null}
              {recipe.cook_minutes !== null ? (
                <View style={styles.metaItem}>
                  <Ionicons name="flame-outline" size={16} color={colors.primary} />
                  <Text style={styles.metaValue}>{recipe.cook_minutes}m cook</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {recipe.tags.length > 0 ? (
            <View style={styles.tagRow}>
              {recipe.tags.map((t) => (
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
                    <View style={[styles.tagDot, { backgroundColor: t.color }]} />
                  ) : null}
                  <Text style={styles.tagPillText}>{formatTagLabel(t)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Action Bar */}
          <View style={styles.actions}>
            <Pressable style={styles.cookBtn} onPress={() => setCookingOpen(true)}>
              <Ionicons name="flame" size={18} color="#FFFFFF" />
              <Text style={styles.cookBtnText}>Cooking Mode</Text>
            </Pressable>

            {recipe.can_edit ? (
              <Pressable
                style={styles.secBtn}
                onPress={() => router.push(`/recipe/edit/${recipe.id}`)}
              >
                <Ionicons name="pencil-outline" size={16} color={colors.primaryDark} />
                <Text style={styles.secBtnText}>Edit</Text>
              </Pressable>
            ) : null}

            {!isOwner ? (
              <Pressable
                style={styles.secBtn}
                disabled={copying}
                onPress={() => void handleSaveCopy()}
              >
                <Ionicons name="copy-outline" size={16} color={colors.primaryDark} />
                <Text style={styles.secBtnText}>{copying ? 'Saving…' : 'Save Copy'}</Text>
              </Pressable>
            ) : (
              <>
                <Pressable
                  style={styles.secBtn}
                  onPress={() => router.push(`/recipe/history/${recipe.id}`)}
                >
                  <Ionicons name="time-outline" size={16} color={colors.primaryDark} />
                  <Text style={styles.secBtnText}>History</Text>
                </Pressable>
                <Pressable
                  style={styles.deleteBtn}
                  disabled={deleting}
                  onPress={handleDeleteRecipe}
                  accessibilityLabel="Delete recipe"
                >
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  <Text style={styles.deleteBtnText}>
                    {deleting ? 'Deleting…' : 'Delete'}
                  </Text>
                </Pressable>
              </>
            )}
          </View>

          {/* Dynamic Sections */}
          {recipe.sections.map((section) => (
            <View key={section.id} style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{section.title}</Text>

              {section.kind === 'ingredients'
                ? (section.items as IngredientItem[]).map((item, idx) => {
                    const key = `${section.id}-${idx}`;
                    const isChecked = Boolean(checked[key]);
                    return (
                      <Pressable
                        key={key}
                        onPress={() =>
                          setChecked((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                        style={styles.ingredientRow}
                      >
                        <Ionicons
                          name={isChecked ? 'checkbox' : 'square-outline'}
                          size={22}
                          color={isChecked ? colors.primary : colors.textMuted}
                        />
                        <Text style={[styles.itemText, isChecked && styles.checkedText]}>
                          {[item.qty, item.unit, item.name].filter(Boolean).join(' ')}
                          {item.note ? ` (${item.note})` : ''}
                        </Text>
                      </Pressable>
                    );
                  })
                : null}

              {section.kind === 'steps'
                ? (section.items as StepItem[]).map((step, idx) => (
                    <View key={`${section.id}-${idx}`} style={styles.stepRow}>
                      <View style={styles.stepHeader}>
                        <Text style={styles.stepNum}>Step {idx + 1}</Text>
                        {step.timer_sec && step.timer_sec > 0 ? (
                          <View style={styles.timerChip}>
                            <Ionicons name="timer-outline" size={13} color={colors.primaryDark} />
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
                  ))
                : null}

              {section.kind === 'text'
                ? (section.items as TextItem[]).map((t, idx) => (
                    <Text key={`${section.id}-${idx}`} style={styles.itemText}>
                      {t.text}
                    </Text>
                  ))
                : null}
            </View>
          ))}
        </View>
      </ScrollView>

      <CookingModeModal
        visible={cookingOpen}
        recipe={recipe}
        onClose={() => setCookingOpen(false)}
      />
    </>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { paddingBottom: 48 },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      gap: 12,
      backgroundColor: colors.bg,
    },
    errorText: { fontSize: 15, color: colors.danger, textAlign: 'center' },
    body: { padding: 16, gap: 14 },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 10,
    },
    title: { flex: 1, fontSize: 24, fontWeight: '800', color: colors.text },
    copyBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      alignSelf: 'flex-start',
    },
    copyBannerText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
    attribution: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
    description: { fontSize: 15, color: colors.text, lineHeight: 22 },
    metaBar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 14,
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    metaValue: { fontSize: 13, fontWeight: '700', color: colors.text },
    tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    tagPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 3,
    },
    tagDot: { width: 7, height: 7, borderRadius: 4 },
    tagPillText: { fontSize: 12, fontWeight: '700', color: colors.text },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    cookBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderRadius: 12,
    },
    cookBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    secBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderRadius: 12,
    },
    secBtnText: { color: colors.primaryDark, fontWeight: '700', fontSize: 14 },
    deleteBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.danger,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
    },
    deleteBtnText: { color: colors.danger, fontWeight: '700', fontSize: 14 },
    sectionCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 10,
    },
    sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
    ingredientRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 3 },
    stepRow: {
      gap: 6,
      paddingBottom: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    stepHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    stepNum: { fontSize: 13, fontWeight: '800', color: colors.primaryDark },
    timerChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primarySoft,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 999,
    },
    timerChipText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
    itemText: { flex: 1, fontSize: 15, lineHeight: 22, color: colors.text },
    checkedText: { textDecorationLine: 'line-through', color: colors.textMuted },
    stepMediaRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
    stepThumbWrap: { position: 'relative', borderRadius: 10, overflow: 'hidden' },
    stepThumb: { width: 88, height: 64 },
    stepPlayIcon: { position: 'absolute', top: 21, left: 33 },
  });
