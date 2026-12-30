import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CategoryEditorForm } from '@/components/CategoryEditorModal';
import { M3SheetHandle } from '@/components/M3Primitives';
import type { Tag } from '@/types/domain';
import {
  getM3GroupRadius,
  useTheme,
  withAlpha,
  type ThemeColors,
} from '@/lib/theme';

interface TagPickerModalProps {
  visible: boolean;
  onClose: () => void;
  tags: Tag[];
  selectedTagIds: string[];
  onToggleTag: (tagId: string) => void;
  onCreateTag: (
    name: string,
    color: string,
    emoji: string | null,
  ) => Promise<Tag | void>;
}

export function TagPickerModal({
  visible,
  onClose,
  tags,
  selectedTagIds,
  onToggleTag,
  onCreateTag,
}: TagPickerModalProps) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [creatingMode, setCreatingMode] = useState(false);

  const selectedSet = new Set(selectedTagIds);

  function handleClose() {
    setCreatingMode(false);
    onClose();
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <M3SheetHandle />
          <View style={styles.header}>
            <Text style={styles.title}>
              {creatingMode ? 'New Category' : 'Categories'}
            </Text>
            <Pressable
              onPress={() =>
                creatingMode ? setCreatingMode(false) : handleClose()
              }
              style={styles.closeCircle}
              hitSlop={8}
            >
              <Ionicons
                name={creatingMode ? 'arrow-back' : 'close'}
                size={20}
                color={colors.text}
              />
            </Pressable>
          </View>

          {creatingMode ? (
            <CategoryEditorForm
              submitLabel="Create & Select"
              onCancel={() => setCreatingMode(false)}
              onSave={async ({ name, color, emoji }) => {
                const created = await onCreateTag(name, color, emoji);
                if (created && !selectedSet.has(created.id)) {
                  onToggleTag(created.id);
                }
                setCreatingMode(false);
              }}
            />
          ) : (
            <>
              <Pressable
                style={styles.newCategoryBtn}
                onPress={() => setCreatingMode(true)}
              >
                <Ionicons
                  name="add"
                  size={18}
                  color={colors.text}
                />
                <Text style={styles.newCategoryBtnText}>
                  Create Custom Category
                </Text>
              </Pressable>

              <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
                {tags.map((tag, idx) => {
                  const checked = selectedSet.has(tag.id);
                  const cleanEmoji = tag.emoji?.trim();
                  return (
                    <Pressable
                      key={tag.id}
                      onPress={() => onToggleTag(tag.id)}
                      style={[
                        styles.tagRow,
                        getM3GroupRadius(idx, tags.length, 24, 6),
                        checked && styles.tagRowSelected,
                      ]}
                    >
                      <View
                        style={[
                          styles.iconBadge,
                          {
                            backgroundColor: withAlpha(
                              tag.color,
                              isDark ? '3D' : '22',
                            ),
                          },
                        ]}
                      >
                        {cleanEmoji ? (
                          <Text style={styles.emoji}>{cleanEmoji}</Text>
                        ) : (
                          <View
                            style={[styles.dot, { backgroundColor: tag.color }]}
                          />
                        )}
                      </View>
                      <Text style={styles.tagName}>{tag.name}</Text>
                      <View
                        style={[
                          styles.checkCircle,
                          checked && styles.checkCircleActive,
                        ]}
                      >
                        {checked ? (
                          <Ionicons
                            name="checkmark"
                            size={15}
                            color={colors.onPrimary}
                          />
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
                {tags.length === 0 ? (
                  <Text style={styles.empty}>
                    No categories yet. Tap above to create your first one.
                  </Text>
                ) : null}
              </ScrollView>

              <Pressable style={styles.doneBtn} onPress={handleClose}>
                <Text style={styles.doneBtnText}>Done</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 24,
      maxHeight: '88%',
      gap: 14,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    title: {
      fontSize: 24,
      fontWeight: '800',
      letterSpacing: -0.5,
      color: colors.text,
    },
    closeCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    newCategoryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 13,
      borderRadius: 999,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.border,
    },
    newCategoryBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    list: {
      maxHeight: 340,
    },
    listContent: {
      gap: 3,
    },
    tagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colors.surfaceLow,
      gap: 12,
    },
    tagRowSelected: {
      backgroundColor: colors.surfaceAlt,
    },
    iconBadge: {
      width: 38,
      height: 38,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emoji: {
      fontSize: 18,
    },
    dot: {
      width: 12,
      height: 12,
      borderRadius: 6,
    },
    tagName: {
      flex: 1,
      fontSize: 15,
      color: colors.text,
      fontWeight: '700',
    },
    checkCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.surfaceHighest,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkCircleActive: {
      backgroundColor: colors.primary,
    },
    empty: {
      color: colors.textMuted,
      textAlign: 'center',
      paddingVertical: 20,
    },
    doneBtn: {
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingVertical: 15,
      alignItems: 'center',
    },
    doneBtnText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: '800',
    },
  });
