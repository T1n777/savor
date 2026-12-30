import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type ThemeColors } from '@/lib/theme';

export interface SelectionAction {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

interface SelectionActionBarProps {
  selectedCount: number;
  totalSelectableCount: number;
  allSelected: boolean;
  onToggleSelectAll: () => void;
  onCancel: () => void;
  actions: SelectionAction[];
}

export function SelectionActionBar({
  selectedCount,
  totalSelectableCount,
  allSelected,
  onToggleSelectAll,
  onCancel,
  actions,
}: SelectionActionBarProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.leftGroup}>
          <Pressable
            onPress={onCancel}
            style={styles.closeBtn}
            hitSlop={8}
            accessibilityLabel="Exit selection mode"
          >
            <Ionicons name="close" size={19} color={colors.text} />
          </Pressable>
          <Text style={styles.countText}>{selectedCount} selected</Text>
        </View>

        {totalSelectableCount > 0 ? (
          <Pressable
            onPress={onToggleSelectAll}
            style={styles.selectAllBtn}
            accessibilityLabel={allSelected ? 'Deselect all' : 'Select all'}
          >
            <Ionicons
              name={allSelected ? 'checkbox' : 'checkbox-outline'}
              size={16}
              color={colors.onPrimarySoft}
            />
            <Text style={styles.selectAllText}>
              {allSelected ? 'Deselect All' : 'Select All'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {actions.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.actionsRow}
        >
          {actions.map((action) => {
            const isDisabled = Boolean(action.disabled || selectedCount === 0);
            const isDestructive = Boolean(action.destructive);
            return (
              <Pressable
                key={action.id}
                disabled={isDisabled}
                onPress={action.onPress}
                style={[
                  styles.actionBtn,
                  isDestructive && styles.actionBtnDestructive,
                  isDisabled && styles.actionBtnDisabled,
                ]}
                accessibilityLabel={action.label}
              >
                <Ionicons
                  name={action.icon}
                  size={16}
                  color={
                    isDestructive
                      ? colors.onDangerContainer
                      : colors.onPrimary
                  }
                />
                <Text
                  style={[
                    styles.actionText,
                    isDestructive && styles.actionTextDestructive,
                  ]}
                >
                  {action.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      marginHorizontal: 16,
      marginTop: 10,
      marginBottom: 6,
      backgroundColor: colors.surfaceAlt,
      borderRadius: 24,
      padding: 12,
      gap: 10,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    leftGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    closeBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surfaceHighest,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countText: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    selectAllBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
      backgroundColor: colors.surfaceHighest,
    },
    selectAllText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimarySoft,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 999,
      backgroundColor: colors.primary,
    },
    actionBtnDestructive: {
      backgroundColor: colors.dangerContainer,
    },
    actionBtnDisabled: {
      opacity: 0.4,
    },
    actionText: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.onPrimary,
    },
    actionTextDestructive: {
      color: colors.onDangerContainer,
    },
  });
