import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { SectionAction } from '@/services/sectionReducer';
import type {
  IngredientItem,
  RecipeMedia,
  RecipeSection,
  SectionKind,
  StepItem,
  TextItem,
} from '@/types/domain';
import { useTheme, type ThemeColors } from '@/lib/theme';

interface SectionEditorProps {
  sections: RecipeSection[];
  dispatch: (action: SectionAction) => void;
  availableMedia: RecipeMedia[];
}

export function SectionEditor({
  sections,
  dispatch,
  availableMedia,
}: SectionEditorProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [addVisible, setAddVisible] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<SectionKind>('steps');

  function confirmDeleteSection(sec: RecipeSection) {
    Alert.alert(
      'Delete section?',
      `Remove "${sec.title}" and all its items?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => dispatch({ type: 'removeSection', sectionId: sec.id }),
        },
      ],
    );
  }

  function handleAddSection() {
    dispatch({ type: 'addSection', kind: newKind, title: newTitle });
    setNewTitle('');
    setNewKind('steps');
    setAddVisible(false);
  }

  return (
    <View style={styles.container}>
      {sections.map((section, sIdx) => (
        <View key={section.id} style={styles.card}>
          <View style={styles.cardHeader}>
            <TextInput
              style={styles.sectionTitleInput}
              value={section.title}
              onChangeText={(title) =>
                dispatch({ type: 'renameSection', sectionId: section.id, title })
              }
              placeholder="Section name"
              placeholderTextColor={colors.textMuted}
            />
            <View style={styles.headerActions}>
              <Pressable
                onPress={() =>
                  dispatch({ type: 'moveSection', sectionId: section.id, direction: 'up' })
                }
                disabled={sIdx === 0}
                style={sIdx === 0 ? styles.iconDisabled : undefined}
                hitSlop={6}
              >
                <Ionicons name="arrow-up" size={18} color={colors.textMuted} />
              </Pressable>
              <Pressable
                onPress={() =>
                  dispatch({ type: 'moveSection', sectionId: section.id, direction: 'down' })
                }
                disabled={sIdx === sections.length - 1}
                style={sIdx === sections.length - 1 ? styles.iconDisabled : undefined}
                hitSlop={6}
              >
                <Ionicons name="arrow-down" size={18} color={colors.textMuted} />
              </Pressable>
              <Pressable onPress={() => confirmDeleteSection(section)} hitSlop={6}>
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </Pressable>
            </View>
          </View>

          <Text style={styles.kindBadge}>
            {section.kind === 'ingredients'
              ? 'Ingredient list'
              : section.kind === 'steps'
                ? 'Step-by-step instructions'
                : 'Free-form notes'}
          </Text>

          {section.kind === 'ingredients'
            ? (section.items as IngredientItem[]).map((item, idx) => (
                <View key={idx} style={styles.ingredientBlock}>
                  <View style={styles.row}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Qty"
                      placeholderTextColor={colors.textMuted}
                      value={item.qty}
                      onChangeText={(qty) =>
                        dispatch({
                          type: 'updateItem',
                          sectionId: section.id,
                          itemIndex: idx,
                          patch: { qty },
                        })
                      }
                    />
                    <TextInput
                      style={[styles.input, { flex: 1.2 }]}
                      placeholder="Unit"
                      placeholderTextColor={colors.textMuted}
                      value={item.unit}
                      onChangeText={(unit) =>
                        dispatch({
                          type: 'updateItem',
                          sectionId: section.id,
                          itemIndex: idx,
                          patch: { unit },
                        })
                      }
                    />
                    <Pressable
                      onPress={() =>
                        dispatch({ type: 'removeItem', sectionId: section.id, itemIndex: idx })
                      }
                      hitSlop={6}
                    >
                      <Ionicons name="close-circle-outline" size={20} color={colors.textMuted} />
                    </Pressable>
                  </View>
                  <View style={styles.row}>
                    <TextInput
                      style={[styles.input, { flex: 2 }]}
                      placeholder="Ingredient name (e.g. Toor dal)"
                      placeholderTextColor={colors.textMuted}
                      value={item.name}
                      onChangeText={(name) =>
                        dispatch({
                          type: 'updateItem',
                          sectionId: section.id,
                          itemIndex: idx,
                          patch: { name },
                        })
                      }
                    />
                    <TextInput
                      style={[styles.input, { flex: 1.2 }]}
                      placeholder="Note (soaked)"
                      placeholderTextColor={colors.textMuted}
                      value={item.note ?? ''}
                      onChangeText={(note) =>
                        dispatch({
                          type: 'updateItem',
                          sectionId: section.id,
                          itemIndex: idx,
                          patch: { note },
                        })
                      }
                    />
                  </View>
                </View>
              ))
            : null}

          {section.kind === 'steps'
            ? (section.items as StepItem[]).map((step, idx) => (
                <View key={idx} style={styles.stepBlock}>
                  <View style={styles.stepHeaderRow}>
                    <Text style={styles.stepLabel}>Step {idx + 1}</Text>
                    <View style={styles.headerActions}>
                      <Pressable
                        onPress={() =>
                          dispatch({
                            type: 'moveItem',
                            sectionId: section.id,
                            itemIndex: idx,
                            direction: 'up',
                          })
                        }
                        disabled={idx === 0}
                        style={idx === 0 ? styles.iconDisabled : undefined}
                        hitSlop={6}
                      >
                        <Ionicons name="chevron-up" size={18} color={colors.textMuted} />
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          dispatch({
                            type: 'moveItem',
                            sectionId: section.id,
                            itemIndex: idx,
                            direction: 'down',
                          })
                        }
                        disabled={idx === section.items.length - 1}
                        style={idx === section.items.length - 1 ? styles.iconDisabled : undefined}
                        hitSlop={6}
                      >
                        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          dispatch({ type: 'removeItem', sectionId: section.id, itemIndex: idx })
                        }
                        hitSlop={6}
                      >
                        <Ionicons name="close-circle-outline" size={20} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  </View>

                  <TextInput
                    style={[styles.input, styles.multiline]}
                    placeholder="Describe this step..."
                    placeholderTextColor={colors.textMuted}
                    multiline
                    value={step.text}
                    onChangeText={(text) =>
                      dispatch({
                        type: 'updateItem',
                        sectionId: section.id,
                        itemIndex: idx,
                        patch: { text },
                      })
                    }
                  />

                  <View style={styles.row}>
                    <Ionicons name="timer-outline" size={16} color={colors.textMuted} />
                    <TextInput
                      style={[styles.input, { width: 120 }]}
                      placeholder="Timer (mins)"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="numeric"
                      value={step.timer_sec ? String(Math.round(step.timer_sec / 60)) : ''}
                      onChangeText={(raw) => {
                        const mins = Number(raw);
                        dispatch({
                          type: 'updateItem',
                          sectionId: section.id,
                          itemIndex: idx,
                          patch: {
                            timer_sec: Number.isFinite(mins) && mins > 0 ? Math.round(mins * 60) : null,
                          },
                        });
                      }}
                    />
                  </View>

                  {availableMedia.length > 0 ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={styles.mediaTagRow}>
                        {availableMedia.map((m, mIdx) => {
                          const linked = (step.media_ids ?? []).includes(m.id);
                          return (
                            <Pressable
                              key={m.id}
                              onPress={() =>
                                dispatch({
                                  type: 'toggleStepMedia',
                                  sectionId: section.id,
                                  itemIndex: idx,
                                  mediaId: m.id,
                                })
                              }
                              style={[styles.mediaChip, linked && styles.mediaChipActive]}
                            >
                              <Ionicons
                                name={m.type === 'video' ? 'videocam' : 'image'}
                                size={13}
                                color={linked ? '#FFFFFF' : colors.textMuted}
                              />
                              <Text
                                style={[
                                  styles.mediaChipText,
                                  linked && { color: '#FFFFFF' },
                                ]}
                              >
                                {m.type === 'video' ? `Video ${mIdx + 1}` : `Photo ${mIdx + 1}`}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </ScrollView>
                  ) : null}
                </View>
              ))
            : null}

          {section.kind === 'text'
            ? (section.items as TextItem[]).map((item, idx) => (
                <View key={idx} style={styles.row}>
                  <TextInput
                    style={[styles.input, styles.multiline, { flex: 1 }]}
                    placeholder="Add tips, serving ideas, or storage notes..."
                    placeholderTextColor={colors.textMuted}
                    multiline
                    value={item.text}
                    onChangeText={(text) =>
                      dispatch({
                        type: 'updateItem',
                        sectionId: section.id,
                        itemIndex: idx,
                        patch: { text },
                      })
                    }
                  />
                  <Pressable
                    onPress={() =>
                      dispatch({ type: 'removeItem', sectionId: section.id, itemIndex: idx })
                    }
                    hitSlop={6}
                  >
                    <Ionicons name="close-circle-outline" size={20} color={colors.textMuted} />
                  </Pressable>
                </View>
              ))
            : null}

          <Pressable
            style={styles.addItemBtn}
            onPress={() => dispatch({ type: 'addItem', sectionId: section.id })}
          >
            <Ionicons name="add" size={18} color={colors.primary} />
            <Text style={styles.addItemText}>
              {section.kind === 'ingredients'
                ? 'Add ingredient'
                : section.kind === 'steps'
                  ? 'Add step'
                  : 'Add note block'}
            </Text>
          </Pressable>
        </View>
      ))}

      <Pressable style={styles.addSectionBtn} onPress={() => setAddVisible(true)}>
        <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
        <Text style={styles.addSectionText}>Add custom section</Text>
      </Pressable>

      <Modal visible={addVisible} transparent animationType="fade" onRequestClose={() => setAddVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>New Section</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Tadka, Spice Paste, Serving Tips"
              placeholderTextColor={colors.textMuted}
              value={newTitle}
              onChangeText={setNewTitle}
            />
            <View style={styles.kindPicker}>
              {(['ingredients', 'steps', 'text'] as SectionKind[]).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => setNewKind(k)}
                  style={[styles.kindOption, newKind === k && styles.kindOptionActive]}
                >
                  <Text
                    style={[
                      styles.kindOptionText,
                      newKind === k && { color: '#FFFFFF' },
                    ]}
                  >
                    {k === 'ingredients' ? 'List' : k === 'steps' ? 'Steps' : 'Notes'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.modalBtns}>
              <Pressable style={styles.cancelBtn} onPress={() => setAddVisible(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.confirmBtn} onPress={handleAddSection}>
                <Text style={styles.confirmText}>Add Section</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      gap: 14,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 10,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    sectionTitleInput: {
      flex: 1,
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
      paddingVertical: 2,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    iconDisabled: {
      opacity: 0.3,
    },
    kindBadge: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginTop: -6,
    },
    ingredientBlock: {
      gap: 6,
      paddingBottom: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    stepBlock: {
      gap: 6,
      paddingBottom: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    stepHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    stepLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryDark,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 8,
      backgroundColor: colors.bg,
      color: colors.text,
      fontSize: 14,
    },
    multiline: {
      minHeight: 62,
      textAlignVertical: 'top',
    },
    mediaTagRow: {
      flexDirection: 'row',
      gap: 6,
      paddingTop: 2,
    },
    mediaChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    mediaChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primaryDark,
    },
    mediaChipText: {
      fontSize: 12,
      color: colors.text,
      fontWeight: '600',
    },
    addItemBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: 10,
      backgroundColor: colors.primarySoft,
    },
    addItemText: {
      color: colors.primaryDark,
      fontSize: 13,
      fontWeight: '700',
    },
    addSectionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 13,
      borderRadius: 14,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.primary,
      backgroundColor: colors.surface,
    },
    addSectionText: {
      color: colors.primaryDark,
      fontSize: 15,
      fontWeight: '700',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      padding: 20,
    },
    modalCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 20,
      gap: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
    },
    kindPicker: {
      flexDirection: 'row',
      gap: 8,
    },
    kindOption: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      backgroundColor: colors.bg,
    },
    kindOptionActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primaryDark,
    },
    kindOptionText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    modalBtns: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 10,
    },
    cancelBtn: {
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    cancelText: {
      color: colors.textMuted,
      fontWeight: '600',
    },
    confirmBtn: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    confirmText: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
  });
