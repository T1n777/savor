import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DIET_LABELS, type Diet } from '@/types/domain';
import { colors, getDietPalette } from '@/lib/theme';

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
  return (
    <View style={styles.container}>
      <Text style={styles.label}>Diet (required)</Text>
      <View style={styles.row}>
        {OPTIONS.map((diet) => {
          const selected = value === diet;
          const palette = getDietPalette(diet);
          return (
            <Pressable
              key={diet}
              disabled={disabled}
              onPress={() => onChange(diet)}
              style={[
                styles.option,
                selected
                  ? { backgroundColor: palette.bg, borderColor: palette.fg }
                  : { backgroundColor: colors.surface, borderColor: colors.border },
                disabled && styles.disabled,
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
            >
              <View style={[styles.dot, { backgroundColor: palette.fg }]} />
              <Text
                style={[
                  styles.optionText,
                  { color: selected ? palette.fg : colors.text },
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

const styles = StyleSheet.create({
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
  },
  disabled: {
    opacity: 0.65,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  optionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  error: {
    fontSize: 12,
    color: colors.danger,
  },
});
