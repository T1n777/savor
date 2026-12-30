import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { TagMatchMode } from '@/services/recipeFilter';
import { colors } from '@/lib/theme';

interface TagChipsProps {
  availableTags: string[];
  selectedTags: string[];
  onToggleTag: (tagName: string) => void;
  matchMode?: TagMatchMode;
  onToggleMatchMode?: () => void;
}

export function TagChips({
  availableTags,
  selectedTags,
  onToggleTag,
  matchMode,
  onToggleMatchMode,
}: TagChipsProps) {
  if (availableTags.length === 0) return null;

  const selectedLower = new Set(selectedTags.map((t) => t.toLowerCase()));

  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {selectedTags.length > 1 && matchMode && onToggleMatchMode ? (
          <Pressable
            onPress={onToggleMatchMode}
            style={styles.modeChip}
            accessibilityLabel="Toggle tag filter match mode"
          >
            <Text style={styles.modeChipText}>
              Match: {matchMode === 'all' ? 'ALL' : 'ANY'}
            </Text>
          </Pressable>
        ) : null}

        {availableTags.map((tagName) => {
          const isSelected = selectedLower.has(tagName.toLowerCase());
          return (
            <Pressable
              key={tagName}
              onPress={() => onToggleTag(tagName)}
              style={[styles.chip, isSelected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                {tagName}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginVertical: 4,
  },
  scrollContent: {
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 2,
  },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.infoSoft,
    borderWidth: 1,
    borderColor: colors.info,
  },
  modeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.info,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryDark,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
});
