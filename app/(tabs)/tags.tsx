import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import { TAG_COLOR_SWATCHES, type Tag } from '@/types/domain';
import { colors } from '@/lib/theme';

export default function TagsScreen() {
  const { session } = useAuth();
  const userId = session?.user?.id ?? '';
  const qc = useQueryClient();

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(TAG_COLOR_SWATCHES[0]);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<string>(TAG_COLOR_SWATCHES[0]);
  const [error, setError] = useState<string | null>(null);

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

  async function handleAdd() {
    if (!newName.trim()) return;
    setError(null);
    try {
      await createTag(userId, newName, newColor);
      setNewName('');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add tag');
    }
  }

  async function handleSaveEdit() {
    if (!editingTag || !editName.trim()) return;
    try {
      await updateTag(editingTag.id, { name: editName, color: editColor });
      setEditingTag(null);
      await refresh();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update tag');
    }
  }

  function confirmDelete(tag: Tag) {
    const usage = counts[tag.id] ?? 0;
    Alert.alert(
      `Delete "${tag.name}"?`,
      usage > 0
        ? `This tag is currently used by ${usage} ${usage === 1 ? 'recipe' : 'recipes'}. Removing it may also hide recipes from tag-filtered groups.`
        : 'This tag is not used by any recipe yet.',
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
      <View style={styles.addCard}>
        <Text style={styles.sectionTitle}>Add Custom Tag</Text>
        <View style={styles.addRow}>
          <TextInput
            style={styles.input}
            placeholder="e.g. Breakfast, Kids, Festival"
            placeholderTextColor={colors.textMuted}
            value={newName}
            onChangeText={setNewName}
            onSubmitEditing={() => void handleAdd()}
          />
          <Pressable style={styles.addBtn} onPress={() => void handleAdd()}>
            <Text style={styles.addBtnText}>Add</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.swatches}>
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
          </View>
        </ScrollView>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <FlatList
        data={tags}
        keyExtractor={(t) => t.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={[styles.dot, { backgroundColor: item.color }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.tagName}>{item.name}</Text>
              <Text style={styles.usage}>
                {counts[item.id] ?? 0} {(counts[item.id] ?? 0) === 1 ? 'recipe' : 'recipes'}
                {item.is_default ? ' · Default' : ''}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setEditingTag(item);
                setEditName(item.name);
                setEditColor(item.color);
              }}
              hitSlop={8}
            >
              <Ionicons name="pencil-outline" size={20} color={colors.textMuted} />
            </Pressable>
            <Pressable onPress={() => confirmDelete(item)} hitSlop={8}>
              <Ionicons name="trash-outline" size={20} color={colors.danger} />
            </Pressable>
          </View>
        )}
      />

      <Modal visible={Boolean(editingTag)} transparent animationType="fade" onRequestClose={() => setEditingTag(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Edit Tag</Text>
            <TextInput
              style={styles.input}
              value={editName}
              onChangeText={setEditName}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.swatches}>
                {TAG_COLOR_SWATCHES.map((hex) => (
                  <Pressable
                    key={hex}
                    onPress={() => setEditColor(hex)}
                    style={[
                      styles.swatch,
                      { backgroundColor: hex },
                      editColor === hex && styles.swatchActive,
                    ]}
                  />
                ))}
              </View>
            </ScrollView>
            <View style={styles.modalBtns}>
              <Pressable onPress={() => setEditingTag(null)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={() => void handleSaveEdit()} style={styles.addBtn}>
                <Text style={styles.addBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  addCard: {
    margin: 16,
    marginBottom: 8,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  addRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    backgroundColor: colors.bg,
    color: colors.text,
  },
  addBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '700' },
  swatches: { flexDirection: 'row', gap: 8 },
  swatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchActive: { borderColor: colors.text },
  error: { color: colors.danger, fontSize: 12 },
  list: { padding: 16, paddingTop: 6, gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  dot: { width: 14, height: 14, borderRadius: 7 },
  tagName: { fontSize: 15, fontWeight: '700', color: colors.text },
  usage: { fontSize: 12, color: colors.textMuted },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 20,
    gap: 12,
  },
  modalBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 10 },
  cancelText: { color: colors.textMuted, fontWeight: '600' },
});
