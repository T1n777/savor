import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import { kvStorage, PREF_KEYS } from '@/lib/storage';
import {
  deleteRecipe,
  fetchRecipeDetail,
  saveRecipe,
  VersionConflictError,
} from '@/services/recipeService';
import { createTag, fetchMyTags } from '@/services/tagService';
import {
  fetchMyGroups,
  fetchMyPickedGroupsForRecipe,
  setRecipeGroupPick,
} from '@/services/groupService';
import { deleteRecipeMedia } from '@/services/mediaService';
import { sectionReducer } from '@/services/sectionReducer';
import { QUERY_KEYS } from '@/services/syncService';
import { uploadQueue, type EnqueueMediaInput } from '@/services/uploadQueue';
import { DietBadge } from '@/components/DietBadge';
import { DietSelector } from '@/components/DietSelector';
import { SectionEditor } from '@/components/SectionEditor';
import { TagPickerModal } from '@/components/TagPickerModal';
import {
  createDefaultSections,
  formatTagLabel,
  RecipeEditorFormSchema,
  zodFormResolver,
  type Diet,
  type RecipeEditorFormValues,
  type RecipeMedia,
  type RecipeSection,
} from '@/types/domain';
import { useTheme, withAlpha, type ThemeColors } from '@/lib/theme';

type PendingLocalMedia = Omit<EnqueueMediaInput, 'recipeId'> & { tempId: string };

interface SavedNewDraft {
  form: RecipeEditorFormValues;
  sections: RecipeSection[];
  tagIds: string[];
}

const LEGACY_NEW_DRAFT_KEY = `${PREF_KEYS.recipeDraftPrefix}new`;
const NEW_DRAFT_KEY = `${PREF_KEYS.recipeDraftPrefix}new_v2`;

function makeEmptyFormValues(): RecipeEditorFormValues {
  return {
    title: '',
    description: '',
    diet: null as unknown as Diet,
    servings: '',
    prep_minutes: '',
    cook_minutes: '',
    is_private: false,
    edit_locked: false,
  };
}

function hasAnyUserContent(
  form: Partial<RecipeEditorFormValues>,
  sections: RecipeSection[],
  tagIds: string[],
): boolean {
  if (form.title?.trim() || form.description?.trim()) return true;
  if (form.diet) return true;
  if (form.servings?.trim() || form.prep_minutes?.trim() || form.cook_minutes?.trim()) {
    return true;
  }
  if (tagIds.length > 0) return true;
  for (const s of sections) {
    for (const item of s.items) {
      const rec = item as Record<string, unknown>;
      if (typeof rec.name === 'string' && rec.name.trim()) return true;
      if (typeof rec.qty === 'string' && rec.qty.trim()) return true;
      if (typeof rec.text === 'string' && rec.text.trim()) return true;
    }
  }
  return false;
}

export default function RecipeEditorScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const qc = useQueryClient();

  const submittedRef = useRef(false);

  const [sections, dispatchSections] = useReducer(
    sectionReducer,
    undefined,
    createDefaultSections,
  );
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [pickedGroupIds, setPickedGroupIds] = useState<string[]>([]);
  const [pendingMedia, setPendingMedia] = useState<PendingLocalMedia[]>([]);
  const [recoverableDraft, setRecoverableDraft] = useState<SavedNewDraft | null>(null);
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [expectedVersion, setExpectedVersion] = useState<number | null>(null);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RecipeEditorFormValues>({
    resolver: zodFormResolver(RecipeEditorFormSchema),
    defaultValues: makeEmptyFormValues(),
  });

  const { data: existing, refetch: refetchExisting, isLoading } = useQuery({
    queryKey: QUERY_KEYS.recipeDetail(id ?? ''),
    queryFn: () => fetchRecipeDetail(id!, userId),
    enabled: Boolean(!isNew && id && userId),
  });

  const { data: myTags = [] } = useQuery({
    queryKey: QUERY_KEYS.tags,
    queryFn: () => fetchMyTags(userId),
    enabled: Boolean(userId),
  });

  const { data: myGroups = [] } = useQuery({
    queryKey: QUERY_KEYS.groups,
    queryFn: () => fetchMyGroups(userId),
    enabled: Boolean(userId),
  });

  const isOwner = isNew || !existing || existing.owner_id === userId;
  const isCopy = Boolean(existing?.copied_from_id);

  // Reset state whenever route target (`id`) changes so "+ New Recipe" ALWAYS starts as a clean slate.
  useEffect(() => {
    submittedRef.current = false;
    setConflict(false);
    // Clean up legacy draft key that previously re-saved submitted recipes.
    kvStorage.removeItem(LEGACY_NEW_DRAFT_KEY);

    if (isNew) {
      reset(makeEmptyFormValues());
      dispatchSections({ type: 'replaceAll', sections: createDefaultSections() });
      setSelectedTagIds([]);
      setPickedGroupIds([]);
      setPendingMedia([]);
      setExpectedVersion(null);

      // Check if an interrupted unsaved draft exists, without pre-filling the form automatically.
      const rawDraft = kvStorage.getItem(NEW_DRAFT_KEY);
      if (rawDraft) {
        try {
          const parsed = JSON.parse(rawDraft) as SavedNewDraft;
          if (
            parsed?.form &&
            hasAnyUserContent(
              parsed.form,
              parsed.sections ?? [],
              parsed.tagIds ?? [],
            )
          ) {
            setRecoverableDraft(parsed);
          } else {
            kvStorage.removeItem(NEW_DRAFT_KEY);
            setRecoverableDraft(null);
          }
        } catch {
          kvStorage.removeItem(NEW_DRAFT_KEY);
          setRecoverableDraft(null);
        }
      } else {
        setRecoverableDraft(null);
      }

      setHydrated(true);
      return;
    }

    setHydrated(false);
    setRecoverableDraft(null);
  }, [id, isNew, reset]);

  // Hydrate existing recipe when editing an existing recipe ID.
  useEffect(() => {
    if (isNew || !existing || hydrated) return;

    reset({
      title: existing.title,
      description: existing.description,
      diet: existing.diet,
      servings: existing.servings ? String(existing.servings) : '',
      prep_minutes: existing.prep_minutes !== null ? String(existing.prep_minutes) : '',
      cook_minutes: existing.cook_minutes !== null ? String(existing.cook_minutes) : '',
      is_private: existing.is_private,
      edit_locked: existing.edit_locked,
    });
    dispatchSections({
      type: 'replaceAll',
      sections: existing.sections.length > 0 ? existing.sections : createDefaultSections(),
    });
    setSelectedTagIds(existing.tags.map((t) => t.id));
    setExpectedVersion(existing.version);
    setHydrated(true);

    if (existing.owner_id === userId) {
      void fetchMyPickedGroupsForRecipe(existing.id, userId).then(setPickedGroupIds);
    }
  }, [isNew, existing, hydrated, reset, userId]);

  // Autosave unsaved work-in-progress for new recipes ONLY while unsubmitted and non-empty.
  const watchedForm = useWatch({ control });
  useEffect(() => {
    if (!isNew || !hydrated || submittedRef.current) return;
    if (!hasAnyUserContent(watchedForm, sections, selectedTagIds)) {
      return;
    }
    setRecoverableDraft(null);
    kvStorage.setItem(
      NEW_DRAFT_KEY,
      JSON.stringify({
        form: watchedForm,
        sections,
        tagIds: selectedTagIds,
      }),
    );
  }, [isNew, hydrated, watchedForm, sections, selectedTagIds]);

  function restoreDraft() {
    if (!recoverableDraft) return;
    reset(recoverableDraft.form);
    if (Array.isArray(recoverableDraft.sections) && recoverableDraft.sections.length > 0) {
      dispatchSections({ type: 'replaceAll', sections: recoverableDraft.sections });
    }
    if (Array.isArray(recoverableDraft.tagIds)) {
      setSelectedTagIds(recoverableDraft.tagIds);
    }
    setRecoverableDraft(null);
  }

  function discardDraft() {
    kvStorage.removeItem(NEW_DRAFT_KEY);
    setRecoverableDraft(null);
  }

  async function pickFromLibrary() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      quality: 1,
    });
    if (res.canceled) return;
    const additions: PendingLocalMedia[] = res.assets.map((asset, idx) => {
      const isVideo = asset.type === 'video';
      return {
        tempId: `${Date.now()}-${idx}`,
        localUri: asset.uri,
        mediaType: isVideo ? 'video' : 'image',
        contentType: asset.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg'),
        fileName: asset.fileName || (isVideo ? `video-${idx + 1}.mp4` : `photo-${idx + 1}.jpg`),
        width: asset.width ?? null,
        height: asset.height ?? null,
        durationSec: asset.duration ? asset.duration / 1000 : null,
        position: (existing?.media.length ?? 0) + pendingMedia.length + idx,
      };
    });
    setPendingMedia((prev) => [...prev, ...additions]);
  }

  async function captureCamera(mode: 'image' | 'video') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera permission needed', 'Allow camera access to capture photos or videos.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: mode === 'video' ? ['videos'] : ['images'],
      quality: 1,
    });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    setPendingMedia((prev) => [
      ...prev,
      {
        tempId: `${Date.now()}`,
        localUri: asset.uri,
        mediaType: mode,
        contentType: asset.mimeType || (mode === 'video' ? 'video/mp4' : 'image/jpeg'),
        fileName: asset.fileName || (mode === 'video' ? 'camera-video.mp4' : 'camera-photo.jpg'),
        width: asset.width ?? null,
        height: asset.height ?? null,
        durationSec: asset.duration ? asset.duration / 1000 : null,
        position: (existing?.media.length ?? 0) + prev.length,
      },
    ]);
  }

  function parseOptionalInt(raw: string): number | null {
    const n = Number(raw.trim());
    return raw.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
  }

  async function onSubmit(values: RecipeEditorFormValues) {
    setSaving(true);
    setConflict(false);
    try {
      const result = await saveRecipe(
        {
          id: isNew ? undefined : id,
          title: values.title,
          description: values.description,
          diet: values.diet,
          servings: parseOptionalInt(values.servings),
          prep_minutes: parseOptionalInt(values.prep_minutes),
          cook_minutes: parseOptionalInt(values.cook_minutes),
          is_private: isCopy ? true : values.is_private,
          edit_locked: values.edit_locked,
          sections,
          tag_ids: selectedTagIds,
        },
        {
          isOwner,
          expectedVersion: isNew ? null : expectedVersion,
        },
      );

      // Mark submitted BEFORE clearing draft or updating state so autosave never re-writes it!
      submittedRef.current = true;
      if (isNew) {
        kvStorage.removeItem(NEW_DRAFT_KEY);
        kvStorage.removeItem(LEGACY_NEW_DRAFT_KEY);
        setRecoverableDraft(null);
      }

      // Persist manual group picks if author.
      if (isOwner && !(isCopy || values.is_private)) {
        const pickableGroups = myGroups.filter(
          (g) => g.my_share_mode === 'manual' || g.my_share_mode === 'tags',
        );
        await Promise.all(
          pickableGroups.map((g) =>
            setRecipeGroupPick(g.id, result.id, userId, pickedGroupIds.includes(g.id)),
          ),
        );
      }

      // Enqueue any selected photos/videos for resumable background upload.
      for (const m of pendingMedia) {
        uploadQueue.enqueue({
          recipeId: result.id,
          localUri: m.localUri,
          mediaType: m.mediaType,
          contentType: m.contentType,
          fileName: m.fileName,
          width: m.width,
          height: m.height,
          durationSec: m.durationSec,
          position: m.position,
        });
      }

      // Reset local form back to an empty slate so cached route instances are clean too.
      if (isNew) {
        reset(makeEmptyFormValues());
        dispatchSections({ type: 'replaceAll', sections: createDefaultSections() });
        setSelectedTagIds([]);
        setPickedGroupIds([]);
        setPendingMedia([]);
      }

      await Promise.all([
        qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes }),
        qc.invalidateQueries({ queryKey: QUERY_KEYS.recipeDetail(result.id) }),
      ]);
      router.replace(`/recipe/${result.id}`);
    } catch (err) {
      submittedRef.current = false;
      if (err instanceof VersionConflictError) {
        setConflict(true);
      } else {
        Alert.alert('Save failed', err instanceof Error ? err.message : 'Unexpected error');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleReloadLatest() {
    setConflict(false);
    setHydrated(false);
    await refetchExisting();
  }

  function handleDelete() {
    if (!existing) return;
    Alert.alert(
      'Delete recipe?',
      'This removes it for everyone. Members who saved a private copy will keep theirs.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteRecipe(existing.id);
            await qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes });
            router.replace('/(tabs)');
          },
        },
      ],
    );
  }

  if (!isNew && isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const readyExistingMedia: RecipeMedia[] = existing?.media ?? [];
  const manualGroups = myGroups.filter(
    (g) => g.my_share_mode === 'manual' || g.my_share_mode === 'tags',
  );
  const selectedTagsDisplay = isOwner
    ? myTags.filter((t) => selectedTagIds.includes(t.id))
    : existing?.tags ?? [];

  return (
    <>
      <Stack.Screen options={{ title: isNew ? 'New Recipe' : 'Edit Recipe' }} />
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {isNew && recoverableDraft ? (
          <View style={styles.draftBanner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.draftBannerTitle}>Unsaved draft found</Text>
              <Text style={styles.draftBannerSub} numberOfLines={1}>
                {recoverableDraft.form.title?.trim() || 'Untitled recipe'}
              </Text>
            </View>
            <Pressable style={styles.draftRestoreBtn} onPress={restoreDraft}>
              <Text style={styles.draftRestoreText}>Restore</Text>
            </Pressable>
            <Pressable onPress={discardDraft} hitSlop={8}>
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}

        {conflict ? (
          <View style={styles.conflictBanner}>
            <Text style={styles.conflictText}>
              Someone else updated this recipe while you were editing.
            </Text>
            <Pressable style={styles.reloadBtn} onPress={() => void handleReloadLatest()}>
              <Text style={styles.reloadBtnText}>Reload Latest Changes</Text>
            </Pressable>
          </View>
        ) : null}

        {!isOwner ? (
          <View style={styles.collabNotice}>
            <Ionicons name="people-outline" size={16} color={colors.info} />
            <Text style={styles.collabNoticeText}>
              Editing {existing?.owner_name}&apos;s recipe. Diet, categories, privacy, and delete are restricted to the author.
            </Text>
          </View>
        ) : null}

        {/* Title & description */}
        <View style={styles.card}>
          <Text style={styles.label}>Recipe Title *</Text>
          <Controller
            control={control}
            name="title"
            render={({ field: { onChange, value } }) => (
              <TextInput
                style={styles.input}
                placeholder="e.g. Mysore Masala Dosa"
                placeholderTextColor={colors.textMuted}
                value={value}
                onChangeText={onChange}
              />
            )}
          />
          {errors.title ? <Text style={styles.error}>{errors.title.message}</Text> : null}

          <Text style={styles.label}>Short Description</Text>
          <Controller
            control={control}
            name="description"
            render={({ field: { onChange, value } }) => (
              <TextInput
                style={[styles.input, { minHeight: 64, textAlignVertical: 'top' }]}
                placeholder="Optional story, aroma, or serving notes..."
                placeholderTextColor={colors.textMuted}
                multiline
                value={value}
                onChangeText={onChange}
              />
            )}
          />

          <View style={styles.metaInputs}>
            <View style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>Servings</Text>
              <Controller
                control={control}
                name="servings"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    placeholder="4"
                    placeholderTextColor={colors.textMuted}
                    value={value}
                    onChangeText={onChange}
                  />
                )}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>Prep (min)</Text>
              <Controller
                control={control}
                name="prep_minutes"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    placeholder="15"
                    placeholderTextColor={colors.textMuted}
                    value={value}
                    onChangeText={onChange}
                  />
                )}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>Cook (min)</Text>
              <Controller
                control={control}
                name="cook_minutes"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    placeholder="30"
                    placeholderTextColor={colors.textMuted}
                    value={value}
                    onChangeText={onChange}
                  />
                )}
              />
            </View>
          </View>
        </View>

        {/* Required Diet */}
        <View style={styles.card}>
          {isOwner ? (
            <Controller
              control={control}
              name="diet"
              render={({ field: { onChange, value } }) => (
                <DietSelector
                  value={value ?? null}
                  onChange={onChange}
                  error={errors.diet?.message}
                />
              )}
            />
          ) : (
            <View style={styles.readOnlyRow}>
              <Text style={styles.label}>Diet (author only)</Text>
              {existing ? <DietBadge diet={existing.diet} /> : null}
            </View>
          )}
        </View>

        {/* Photos & Videos */}
        <View style={styles.card}>
          <Text style={styles.label}>Photos & Videos (any length)</Text>
          <View style={styles.mediaBtns}>
            <Pressable style={styles.mediaBtn} onPress={() => void pickFromLibrary()}>
              <Ionicons name="images-outline" size={18} color={colors.primaryDark} />
              <Text style={styles.mediaBtnText}>Gallery</Text>
            </Pressable>
            <Pressable style={styles.mediaBtn} onPress={() => void captureCamera('image')}>
              <Ionicons name="camera-outline" size={18} color={colors.primaryDark} />
              <Text style={styles.mediaBtnText}>Photo</Text>
            </Pressable>
            <Pressable style={styles.mediaBtn} onPress={() => void captureCamera('video')}>
              <Ionicons name="videocam-outline" size={18} color={colors.primaryDark} />
              <Text style={styles.mediaBtnText}>Video</Text>
            </Pressable>
          </View>

          {readyExistingMedia.map((m) => (
            <View key={m.id} style={styles.mediaRow}>
              <Ionicons
                name={m.type === 'video' ? 'videocam' : 'image'}
                size={16}
                color={colors.textMuted}
              />
              <Text style={styles.mediaName}>
                {m.type === 'video' ? 'Video' : 'Photo'} · {m.status}
              </Text>
              <Pressable
                onPress={async () => {
                  await deleteRecipeMedia(m.id);
                  await qc.invalidateQueries({ queryKey: QUERY_KEYS.recipeDetail(id!) });
                }}
              >
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </Pressable>
            </View>
          ))}

          {pendingMedia.map((p) => (
            <View key={p.tempId} style={styles.mediaRow}>
              <Ionicons
                name={p.mediaType === 'video' ? 'videocam' : 'image'}
                size={16}
                color={colors.info}
              />
              <Text style={styles.mediaName} numberOfLines={1}>
                Queued: {p.fileName}
              </Text>
              <Pressable
                onPress={() =>
                  setPendingMedia((prev) => prev.filter((x) => x.tempId !== p.tempId))
                }
              >
                <Ionicons name="close-circle-outline" size={18} color={colors.textMuted} />
              </Pressable>
            </View>
          ))}
        </View>

        {/* Categories */}
        <View style={styles.card}>
          <View style={styles.readOnlyRow}>
            <Text style={styles.label}>Categories</Text>
            {isOwner ? (
              <Pressable onPress={() => setTagModalOpen(true)}>
                <Text style={styles.link}>Edit Categories</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.tagRow}>
            {selectedTagsDisplay.map((t) => (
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
            {selectedTagsDisplay.length === 0 ? (
              <Text style={styles.muted}>No categories selected</Text>
            ) : null}
          </View>
        </View>

        {/* Dynamic Sections */}
        <SectionEditor
          sections={sections}
          dispatch={dispatchSections}
          availableMedia={readyExistingMedia}
        />

        {/* Author-only Privacy, Edit Lock & Manual Group Picks */}
        {isOwner ? (
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Private (never share)</Text>
                <Text style={styles.muted}>
                  {isCopy
                    ? 'Saved copies must stay private.'
                    : 'Overrides all group sharing rules.'}
                </Text>
              </View>
              <Controller
                control={control}
                name="is_private"
                render={({ field: { onChange, value } }) => (
                  <Switch
                    value={isCopy ? true : value}
                    disabled={isCopy}
                    onValueChange={onChange}
                    trackColor={{ false: colors.surfaceAlt, true: colors.primary }}
                    thumbColor="#FFFFFF"
                  />
                )}
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>Lock editing (only I can edit)</Text>
                <Text style={styles.muted}>
                  Stops other group members from editing even when allowed for the group.
                </Text>
              </View>
              <Controller
                control={control}
                name="edit_locked"
                render={({ field: { onChange, value } }) => (
                  <Switch
                    value={value}
                    onValueChange={onChange}
                    trackColor={{ false: colors.surfaceAlt, true: colors.primary }}
                    thumbColor="#FFFFFF"
                  />
                )}
              />
            </View>

            {manualGroups.length > 0 && !isCopy ? (
              <>
                <View style={styles.divider} />
                <Text style={styles.rowTitle}>Hand-pick into groups</Text>
                {manualGroups.map((g) => {
                  const picked = pickedGroupIds.includes(g.id);
                  return (
                    <Pressable
                      key={g.id}
                      style={styles.pickRow}
                      onPress={() =>
                        setPickedGroupIds((prev) =>
                          picked ? prev.filter((x) => x !== g.id) : [...prev, g.id],
                        )
                      }
                    >
                      <Ionicons
                        name={picked ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={picked ? colors.primary : colors.textMuted}
                      />
                      <Text style={styles.mediaName}>{g.name}</Text>
                    </Pressable>
                  );
                })}
              </>
            ) : null}
          </View>
        ) : null}

        <Pressable
          style={[styles.saveBtn, saving && { opacity: 0.65 }]}
          disabled={saving}
          onPress={() => void handleSubmit(onSubmit)()}
        >
          <Text style={styles.saveBtnText}>
            {saving ? 'Saving…' : isNew ? 'Save Recipe' : 'Save Changes'}
          </Text>
        </Pressable>

        {!isNew && isOwner ? (
          <Pressable style={styles.deleteBtn} onPress={handleDelete}>
            <Text style={styles.deleteBtnText}>Delete Recipe</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <TagPickerModal
        visible={tagModalOpen}
        onClose={() => setTagModalOpen(false)}
        tags={myTags}
        selectedTagIds={selectedTagIds}
        onToggleTag={(tid) =>
          setSelectedTagIds((prev) =>
            prev.includes(tid) ? prev.filter((x) => x !== tid) : [...prev, tid],
          )
        }
        onCreateTag={async (name, color, emoji) => {
          const created = await createTag(userId, name, color, emoji);
          await qc.invalidateQueries({ queryKey: QUERY_KEYS.tags });
          return created;
        }}
      />
    </>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 16, gap: 14, paddingBottom: 60 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
    draftBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.infoSoft,
      borderWidth: 1,
      borderColor: colors.info,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    draftBannerTitle: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.info,
    },
    draftBannerSub: {
      fontSize: 12,
      color: colors.text,
    },
    draftRestoreBtn: {
      backgroundColor: colors.info,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    draftRestoreText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 10,
    },
    label: { fontSize: 14, fontWeight: '700', color: colors.text },
    smallLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginBottom: 4 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontSize: 14,
      backgroundColor: colors.bg,
      color: colors.text,
    },
    metaInputs: { flexDirection: 'row', gap: 8 },
    error: { fontSize: 12, color: colors.danger },
    muted: { fontSize: 12, color: colors.textMuted },
    link: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
    readOnlyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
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
    mediaBtns: { flexDirection: 'row', gap: 8 },
    mediaBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primarySoft,
      paddingVertical: 10,
      borderRadius: 10,
    },
    mediaBtnText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
    mediaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
    mediaName: { flex: 1, fontSize: 13, color: colors.text, fontWeight: '600' },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
    pickRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
    conflictBanner: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.danger,
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
      gap: 8,
    },
    conflictText: { color: colors.danger, fontSize: 13, fontWeight: '700' },
    reloadBtn: {
      backgroundColor: colors.danger,
      borderRadius: 8,
      paddingVertical: 8,
      alignItems: 'center',
    },
    reloadBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
    collabNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.infoSoft,
      padding: 12,
      borderRadius: 12,
    },
    collabNoticeText: { flex: 1, fontSize: 12, color: colors.info, fontWeight: '600' },
    saveBtn: {
      backgroundColor: colors.primary,
      borderRadius: 14,
      paddingVertical: 15,
      alignItems: 'center',
    },
    saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
    deleteBtn: {
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.danger,
      borderRadius: 14,
      paddingVertical: 13,
      alignItems: 'center',
    },
    deleteBtnText: { color: colors.danger, fontSize: 15, fontWeight: '700' },
  });
