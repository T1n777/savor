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
            <Ionicons name="close" size={20} color={colors.text} />
          </Pressable>
          <Text style={styles.countText}>
            {selectedCount} selected
          </Text>
        </View>

        {totalSelectableCount > 0 ? (
          <Pressable
            onPress={onToggleSelectAll}
            style={styles.selectAllBtn}
            accessibilityLabel={allSelected ? 'Deselect all' : 'Select all'}
          >
            <Ionicons
              name={allSelected ? 'checkbox' : 'checkbox-outline'}
              size={17}
              color={colors.primaryDark}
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
                  color={isDestructive ? colors.danger : colors.primaryDark}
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
      marginBottom: 4,
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: colors.primary,
      padding: 10,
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
      gap: 8,
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countText: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
    },
    selectAllBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 10,
      backgroundColor: colors.primarySoft,
    },
    selectAllText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryDark,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    actionBtnDestructive: {
      backgroundColor: colors.dangerSoft,
      borderColor: colors.danger,
    },
    actionBtnDisabled: {
      opacity: 0.45,
    },
    actionText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.primaryDark,
    },
    actionTextDestructive: {
      color: colors.danger,
    },
  });
