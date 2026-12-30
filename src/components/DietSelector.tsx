import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DIET_EMOJIS, DIET_LABELS, type Diet } from '@/types/domain';
import { useTheme, type ThemeColors } from '@/lib/theme';

const OPTIONS: Diet[] = ['veg', 'egg', 'non_veg'];

interface DietSelectorProps {
  value: Diet | null;
  onChange: (diet: Diet) => void;
  disabled?: boolean;
  error?: string;
}

export function DietSelector({
  value,
  onChange,
  disabled = false,
  error,
}: DietSelectorProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Diet (required)</Text>
      <View style={styles.row}>
        {OPTIONS.map((diet) => {
          const selected = value === diet;
          return (
            <Pressable
              key={diet}
              disabled={disabled}
              onPress={() => onChange(diet)}
              style={[
                styles.option,
                selected && styles.optionSelected,
                disabled && styles.disabled,
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
            >
              <Text style={styles.emoji}>{DIET_EMOJIS[diet]}</Text>
              <Text
                style={[
                  styles.optionText,
                  selected && styles.optionTextSelected,
                ]}
              >
                {DIET_LABELS[diet]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      gap: 8,
    },
    label: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    row: {
      flexDirection: 'row',
      gap: 8,
    },
    option: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      borderRadius: 12,
      borderWidth: 1.5,
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    optionSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    disabled: {
      opacity: 0.65,
    },
    emoji: {
      fontSize: 16,
    },
    optionText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    optionTextSelected: {
      color: colors.primaryDark,
    },
    error: {
      fontSize: 12,
      color: colors.danger,
    },
  });
