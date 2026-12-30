import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { M3SheetHandle } from '@/components/M3Primitives';
import type {
  CategoryFilterItem,
  LibraryScope,
  TagMatchMode,
} from '@/services/recipeFilter';
import {
  DIET_EMOJIS,
  DIET_LABELS,
  formatTagLabel,
  type Diet,
  type GroupSummary,
} from '@/types/domain';
import { useTheme, withAlpha, type ThemeColors } from '@/lib/theme';

const ALL_DIETS: Diet[] = ['veg', 'egg', 'non_veg'];

interface FilterDropdownModalProps {
  visible: boolean;
  onClose: () => void;
  scope: LibraryScope;
  availableCategories: CategoryFilterItem[];
  selectedTags: string[];
  onToggleTag: (name: string) => void;
  tagMatchMode: TagMatchMode;
  onToggleMatchMode: () => void;
  selectedDiets: Diet[];
  onToggleDiet: (diet: Diet) => void;
  groups: GroupSummary[];
  selectedGroupId: string | null;
  onSelectGroup: (groupId: string | null) => void;
  onClearAll: () => void;
  resultCount: number;
}

export function FilterDropdownModal({
  visible,
  onClose,
  scope,
  availableCategories,
  selectedTags,
  onToggleTag,
  tagMatchMode,
  onToggleMatchMode,
  selectedDiets,
  onToggleDiet,
  groups,
  selectedGroupId,
  onSelectGroup,
  onClearAll,
  resultCount,
}: FilterDropdownModalProps) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const selectedLower = new Set(selectedTags.map((t) => t.toLowerCase()));
  const activeCount =
    selectedDiets.length +
    selectedTags.length +
    (scope === 'shared' && selectedGroupId ? 1 : 0);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <M3SheetHandle />
          <View style={styles.header}>
            <Text style={styles.title}>Filter</Text>
            <View style={styles.headerActions}>
              {activeCount > 0 ? (
                <Pressable
                  onPress={onClearAll}
                  style={styles.resetPill}
                  hitSlop={6}
                >
                  <Text style={styles.resetText}>Reset</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={onClose} style={styles.closeCircle} hitSlop={8}>
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Diet Filter */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>DIET</Text>
              <View style={styles.dietRow}>
                {ALL_DIETS.map((d) => {
                  const active = selectedDiets.includes(d);
                  return (
                    <Pressable
                      key={d}
                      onPress={() => onToggleDiet(d)}
                      style={[styles.dietChip, active && styles.dietChipActive]}
                    >
                      <Text style={styles.dietEmoji}>{DIET_EMOJIS[d]}</Text>
                      <Text
                        style={[
                          styles.dietChipText,
                          active && styles.dietChipTextActive,
                        ]}
                      >
                        {DIET_LABELS[d]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Categories Filter */}
            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionLabel}>CATEGORIES</Text>
                {selectedTags.length > 1 ? (
                  <Pressable
                    onPress={onToggleMatchMode}
                    style={styles.matchModeBtn}
                  >
                    <Text style={styles.matchModeText}>
                      Match: {tagMatchMode === 'all' ? 'ALL' : 'ANY'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {availableCategories.length === 0 ? (
                <Text style={styles.emptyNote}>
                  No categories yet. Add categories in the Categories tab.
                </Text>
              ) : (
                <View style={styles.wrapGrid}>
                  {availableCategories.map((cat) => {
                    const active = selectedLower.has(cat.name.toLowerCase());
                    return (
                      <Pressable
                        key={cat.name.toLowerCase()}
                        onPress={() => onToggleTag(cat.name)}
                        style={[
                          styles.categoryChip,
                          active
                            ? {
                                backgroundColor: withAlpha(
                                  cat.color,
                                  isDark ? '48' : '2A',
                                ),
                              }
                            : {
                                backgroundColor: colors.surfaceAlt,
                              },
                        ]}
                      >
                        {!cat.emoji ? (
                          <View
                            style={[
                              styles.colorDot,
                              { backgroundColor: cat.color },
                            ]}
                          />
                        ) : null}
                        <Text
                          style={[
                            styles.categoryChipText,
                            active && styles.categoryChipTextActive,
                          ]}
                        >
                          {formatTagLabel(cat)}
                        </Text>
                        {active ? (
                          <Ionicons
                            name="checkmark"
                            size={15}
                            color={colors.text}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Shared Group Filter */}
            {scope === 'shared' && groups.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>GROUP</Text>
                <View style={styles.wrapGrid}>
                  <Pressable
                    onPress={() => onSelectGroup(null)}
                    style={[
                      styles.groupChip,
                      selectedGroupId === null && styles.groupChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.groupChipText,
                        selectedGroupId === null && styles.groupChipTextActive,
                      ]}
                    >
                      All Groups
                    </Text>
                  </Pressable>
                  {groups.map((g) => {
                    const active = selectedGroupId === g.id;
                    return (
                      <Pressable
                        key={g.id}
                        onPress={() => onSelectGroup(active ? null : g.id)}
                        style={[styles.groupChip, active && styles.groupChipActive]}
                      >
                        <Text
                          style={[
                            styles.groupChipText,
                            active && styles.groupChipTextActive,
                          ]}
                        >
                          {g.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </ScrollView>

          <Pressable style={styles.doneBtn} onPress={onClose}>
            <Text style={styles.doneBtnText}>
              Show {resultCount} {resultCount === 1 ? 'Recipe' : 'Recipes'}
            </Text>
          </Pressable>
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
      maxHeight: '86%',
      gap: 16,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    title: {
      fontSize: 24,
      fontWeight: '800',
      letterSpacing: -0.5,
      color: colors.text,
    },
    resetPill: {
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.dangerSoft,
    },
    resetText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.danger,
    },
    closeCircle: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scrollContent: {
      gap: 20,
      paddingBottom: 6,
    },
    section: {
      gap: 10,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionLabel: {
      fontSize: 12,
      fontWeight: '800',
      color: colors.textMuted,
      letterSpacing: 1,
    },
    dietRow: {
      flexDirection: 'row',
      gap: 8,
    },
    dietChip: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 12,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    dietChipActive: {
      backgroundColor: colors.primary,
    },
    dietEmoji: {
      fontSize: 15,
    },
    dietChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    dietChipTextActive: {
      color: colors.onPrimary,
      fontWeight: '800',
    },
    matchModeBtn: {
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    matchModeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    wrapGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    categoryChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 999,
    },
    colorDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
    },
    categoryChipText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    categoryChipTextActive: {
      fontWeight: '800',
    },
    emptyNote: {
      fontSize: 13,
      color: colors.textMuted,
      paddingVertical: 6,
    },
    groupChip: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: colors.surfaceAlt,
    },
    groupChipActive: {
      backgroundColor: colors.primary,
    },
    groupChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    groupChipTextActive: {
      color: colors.onPrimary,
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
