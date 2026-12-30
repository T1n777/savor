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
import { M3SegmentedRow, M3SheetHandle } from '@/components/M3Primitives';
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

const KIND_OPTIONS: Array<{ value: SectionKind; label: string }> = [
  { value: 'ingredients', label: 'List' },
  { value: 'steps', label: 'Steps' },
  { value: 'text', label: 'Notes' },
];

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
            <View style={{ flex: 1 }}>
              <TextInput
                style={styles.sectionTitleInput}
                value={section.title}
                onChangeText={(title) =>
                  dispatch({ type: 'renameSection', sectionId: section.id, title })
                }
                placeholder="Section name"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={styles.kindBadge}>
                {section.kind === 'ingredients'
                  ? 'INGREDIENT LIST'
                  : section.kind === 'steps'
                    ? 'STEP-BY-STEP'
                    : 'NOTES'}
              </Text>
            </View>

            <View style={styles.headerActions}>
              <Pressable
                onPress={() =>
                  dispatch({ type: 'moveSection', sectionId: section.id, direction: 'up' })
                }
                disabled={sIdx === 0}
                style={[styles.circleAction, sIdx === 0 && styles.iconDisabled]}
                hitSlop={6}
              >
                <Ionicons name="arrow-up" size={16} color={colors.text} />
              </Pressable>
              <Pressable
                onPress={() =>
                  dispatch({ type: 'moveSection', sectionId: section.id, direction: 'down' })
                }
                disabled={sIdx === sections.length - 1}
                style={[
                  styles.circleAction,
                  sIdx === sections.length - 1 && styles.iconDisabled,
                ]}
                hitSlop={6}
              >
                <Ionicons name="arrow-down" size={16} color={colors.text} />
              </Pressable>
              <Pressable
                onPress={() => confirmDeleteSection(section)}
                style={[styles.circleAction, styles.circleActionDanger]}
                hitSlop={6}
              >
                <Ionicons name="trash-outline" size={16} color={colors.danger} />
              </Pressable>
            </View>
          </View>

          {section.kind === 'ingredients'
            ? (section.items as IngredientItem[]).map((item, idx) => (
                <View key={idx} style={styles.itemTile}>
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
                      style={styles.smallRemoveBtn}
                      hitSlop={6}
                    >
                      <Ionicons name="close" size={16} color={colors.textMuted} />
                    </Pressable>
                  </View>
                  <View style={styles.row}>
                    <TextInput
                      style={[styles.input, { flex: 2 }]}
                      placeholder="Ingredient (e.g. Toor dal)"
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
                      placeholder="Note"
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
                <View key={idx} style={styles.itemTile}>
                  <View style={styles.stepHeaderRow}>
                    <View style={styles.stepNumPill}>
                      <Text style={styles.stepLabel}>Step {idx + 1}</Text>
                    </View>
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
                        style={styles.smallRemoveBtn}
                        hitSlop={6}
                      >
                        <Ionicons name="close" size={16} color={colors.textMuted} />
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
                      style={[styles.input, { width: 130 }]}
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
                                color={linked ? colors.onPrimary : colors.textMuted}
                              />
                              <Text
                                style={[
                                  styles.mediaChipText,
                                  linked && { color: colors.onPrimary },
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
                    style={styles.smallRemoveBtn}
                    hitSlop={6}
                  >
                    <Ionicons name="close" size={16} color={colors.textMuted} />
                  </Pressable>
                </View>
              ))
            : null}

          <Pressable
            style={styles.addItemBtn}
            onPress={() => dispatch({ type: 'addItem', sectionId: section.id })}
          >
            <Ionicons name="add" size={18} color={colors.onPrimarySoft} />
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
        <Ionicons name="add" size={19} color={colors.text} />
        <Text style={styles.addSectionText}>Add custom section</Text>
      </Pressable>

      <Modal
        visible={addVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <M3SheetHandle />
            <Text style={styles.modalTitle}>New Section</Text>
            <TextInput
              style={styles.sheetInput}
              placeholder="e.g. Tadka, Spice Paste, Serving Tips"
              placeholderTextColor={colors.textMuted}
              value={newTitle}
              onChangeText={setNewTitle}
            />
            <M3SegmentedRow
              options={KIND_OPTIONS}
              value={newKind}
              onChange={setNewKind}
            />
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
      gap: 12,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 26,
      padding: 16,
      gap: 10,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    sectionTitleInput: {
      fontSize: 20,
      fontWeight: '800',
      letterSpacing: -0.3,
      color: colors.text,
      paddingVertical: 2,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    circleAction: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    circleActionDanger: {
      backgroundColor: colors.dangerSoft,
    },
    iconDisabled: {
      opacity: 0.3,
    },
    kindBadge: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.textMuted,
      letterSpacing: 1,
    },
    itemTile: {
      gap: 8,
      padding: 12,
      borderRadius: 18,
      backgroundColor: colors.surfaceLow,
    },
    stepHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    stepNumPill: {
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    stepLabel: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.text,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    smallRemoveBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    input: {
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      color: colors.text,
      fontSize: 14,
    },
    sheetInput: {
      borderRadius: 18,
      paddingHorizontal: 16,
      paddingVertical: 13,
      backgroundColor: colors.surfaceLow,
      color: colors.text,
      fontSize: 15,
    },
    multiline: {
      minHeight: 64,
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
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surface,
    },
    mediaChipActive: {
      backgroundColor: colors.primary,
    },
    mediaChipText: {
      fontSize: 12,
      color: colors.text,
      fontWeight: '700',
    },
    addItemBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      borderRadius: 999,
      backgroundColor: colors.primarySoft,
    },
    addItemText: {
      color: colors.onPrimarySoft,
      fontSize: 13,
      fontWeight: '700',
    },
    addSectionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 15,
      borderRadius: 999,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.border,
    },
    addSectionText: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    modalSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 30,
      borderTopRightRadius: 30,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 28,
      gap: 16,
    },
    modalTitle: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.text,
    },
    modalBtns: {
      flexDirection: 'row',
      gap: 10,
    },
    cancelBtn: {
      paddingHorizontal: 20,
      paddingVertical: 13,
      borderRadius: 999,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelText: {
      color: colors.textMuted,
      fontWeight: '700',
    },
    confirmBtn: {
      flex: 1,
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingVertical: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    confirmText: {
      color: colors.onPrimary,
      fontWeight: '800',
      fontSize: 15,
    },
  });
