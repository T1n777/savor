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
import type { Tag } from '@/types/domain';
import { useTheme, withAlpha, type ThemeColors } from '@/lib/theme';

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
          <View style={styles.header}>
            <Text style={styles.title}>
              {creatingMode ? 'New Category' : 'Select Categories'}
            </Text>
            <Pressable
              onPress={() =>
                creatingMode ? setCreatingMode(false) : handleClose()
              }
              hitSlop={10}
            >
              <Ionicons
                name={creatingMode ? 'arrow-back' : 'close'}
                size={24}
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
                  name="add-circle-outline"
                  size={19}
                  color={colors.primaryDark}
                />
                <Text style={styles.newCategoryBtnText}>
                  Create Custom Category (Emoji & Color)
                </Text>
              </Pressable>

              <ScrollView style={styles.list}>
                {tags.map((tag) => {
                  const checked = selectedSet.has(tag.id);
                  const cleanEmoji = tag.emoji?.trim();
                  return (
                    <Pressable
                      key={tag.id}
                      onPress={() => onToggleTag(tag.id)}
                      style={styles.tagRow}
                    >
                      <View
                        style={[
                          styles.iconBadge,
                          {
                            backgroundColor: withAlpha(
                              tag.color,
                              isDark ? '38' : '1E',
                            ),
                            borderColor: withAlpha(tag.color, '77'),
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
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={checked ? colors.primary : colors.textMuted}
                      />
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
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      maxHeight: '88%',
      gap: 12,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    title: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
    },
    newCategoryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 11,
      borderRadius: 12,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    newCategoryBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryDark,
    },
    list: {
      maxHeight: 330,
    },
    tagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      gap: 10,
    },
    iconBadge: {
      width: 34,
      height: 34,
      borderRadius: 10,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emoji: {
      fontSize: 17,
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
    empty: {
      color: colors.textMuted,
      textAlign: 'center',
      paddingVertical: 20,
    },
    doneBtn: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
    },
    doneBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },
  });
