import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TAG_COLOR_SWATCHES, type Tag } from '@/types/domain';
import { colors } from '@/lib/theme';

interface TagPickerModalProps {
  visible: boolean;
  onClose: () => void;
  tags: Tag[];
  selectedTagIds: string[];
  onToggleTag: (tagId: string) => void;
  onCreateTag: (name: string, color: string) => Promise<Tag | void>;
}

export function TagPickerModal({
  visible,
  onClose,
  tags,
  selectedTagIds,
  onToggleTag,
  onCreateTag,
}: TagPickerModalProps) {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(TAG_COLOR_SWATCHES[0]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSet = new Set(selectedTagIds);

  async function handleCreate() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setCreating(true);
    setError(null);
    try {
      const created = await onCreateTag(trimmed, newColor);
      if (created && !selectedSet.has(created.id)) {
        onToggleTag(created.id);
      }
      setNewName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create tag');
    } finally {
      setCreating(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Select Tags</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.createRow}>
            <TextInput
              style={styles.input}
              placeholder="New tag (e.g. Breakfast)"
              placeholderTextColor={colors.textMuted}
              value={newName}
              onChangeText={setNewName}
              onSubmitEditing={handleCreate}
            />
            <Pressable
              style={[styles.addBtn, (!newName.trim() || creating) && styles.disabled]}
              onPress={handleCreate}
              disabled={!newName.trim() || creating}
            >
              <Text style={styles.addBtnText}>{creating ? '...' : 'Add'}</Text>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.swatchRow}>
            {TAG_COLOR_SWATCHES.map((hex) => (
              <Pressable
                key={hex}
                onPress={() => setNewColor(hex)}
                style={[
                  styles.swatch,
                  { backgroundColor: hex },
                  newColor === hex && styles.swatchActive,
                ]}
              />
            ))}
          </ScrollView>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <ScrollView style={styles.list}>
            {tags.map((tag) => {
              const checked = selectedSet.has(tag.id);
              return (
                <Pressable
                  key={tag.id}
                  onPress={() => onToggleTag(tag.id)}
                  style={styles.tagRow}
                >
                  <View style={[styles.dot, { backgroundColor: tag.color }]} />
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
              <Text style={styles.empty}>No tags yet. Create your first one above.</Text>
            ) : null}
          </ScrollView>

          <Pressable style={styles.doneBtn} onPress={onClose}>
            <Text style={styles.doneBtnText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '80%',
    gap: 12,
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
  createRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.bg,
  },
  addBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  addBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.5,
  },
  swatchRow: {
    maxHeight: 34,
  },
  swatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
    marginRight: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchActive: {
    borderColor: colors.text,
  },
  error: {
    color: colors.danger,
    fontSize: 12,
  },
  list: {
    maxHeight: 280,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: 10,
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
    fontWeight: '600',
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
    fontWeight: '700',
  },
});
