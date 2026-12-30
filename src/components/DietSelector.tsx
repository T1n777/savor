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
      <Text style={styles.label}>Diet</Text>
      <View style={styles.track}>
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
      gap: 10,
    },
    label: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.7,
    },
    track: {
      flexDirection: 'row',
      gap: 6,
      backgroundColor: colors.surfaceLow,
      borderRadius: 999,
      padding: 4,
    },
    option: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      borderRadius: 999,
    },
    optionSelected: {
      backgroundColor: colors.primary,
    },
    disabled: {
      opacity: 0.65,
    },
    emoji: {
      fontSize: 15,
    },
    optionText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textMuted,
    },
    optionTextSelected: {
      color: colors.onPrimary,
      fontWeight: '800',
    },
    error: {
      fontSize: 12,
      color: colors.danger,
    },
  });
