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
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="options-outline" size={20} color={colors.primary} />
              <Text style={styles.title}>Filter Recipes</Text>
            </View>
            <View style={styles.headerActions}>
              {activeCount > 0 ? (
                <Pressable onPress={onClearAll} hitSlop={8}>
                  <Text style={styles.resetText}>Reset all</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={onClose} hitSlop={10}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Diet Filter */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Diet</Text>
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
                <Text style={styles.sectionLabel}>Categories</Text>
                {selectedTags.length > 1 ? (
                  <Pressable
                    onPress={onToggleMatchMode}
                    style={styles.matchModeBtn}
                  >
                    <Text style={styles.matchModeText}>
                      Match: {tagMatchMode === 'all' ? 'ALL selected' : 'ANY selected'}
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
                                borderColor: cat.color,
                                backgroundColor: withAlpha(
                                  cat.color,
                                  isDark ? '40' : '22',
                                ),
                              }
                            : {
                                borderColor: colors.border,
                                backgroundColor: colors.bg,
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
                            name="checkmark-circle"
                            size={15}
                            color={colors.primary}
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
                <Text style={styles.sectionLabel}>Group</Text>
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
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      maxHeight: '85%',
      gap: 14,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    title: {
      fontSize: 19,
      fontWeight: '800',
      color: colors.text,
    },
    resetText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.danger,
    },
    scrollContent: {
      gap: 18,
      paddingBottom: 6,
    },
    section: {
      gap: 8,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionLabel: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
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
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    dietChipActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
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
      color: colors.primaryDark,
    },
    matchModeBtn: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: colors.infoSoft,
      borderWidth: 1,
      borderColor: colors.info,
    },
    matchModeText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.info,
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
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      borderWidth: 1.5,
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
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    groupChipActive: {
      borderColor: colors.info,
      backgroundColor: colors.infoSoft,
    },
    groupChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    groupChipTextActive: {
      color: colors.info,
    },
    doneBtn: {
      backgroundColor: colors.primary,
      borderRadius: 14,
      paddingVertical: 14,
      alignItems: 'center',
    },
    doneBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },
  });
