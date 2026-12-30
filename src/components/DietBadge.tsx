import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DIET_LABELS, type Diet } from '@/types/domain';
import { getDietPalette } from '@/lib/theme';

interface DietBadgeProps {
  diet: Diet;
  compact?: boolean;
}

export function DietBadge({ diet, compact = false }: DietBadgeProps) {
  const palette = getDietPalette(diet);

  return (
    <View
      style={[
        styles.badge,
        compact && styles.compact,
        { backgroundColor: palette.bg, borderColor: palette.fg },
      ]}
      accessibilityLabel={`Diet: ${DIET_LABELS[diet]}`}
    >
      <View style={[styles.dot, { backgroundColor: palette.fg }]} />
      <Text style={[styles.label, compact && styles.compactLabel, { color: palette.fg }]}>
        {DIET_LABELS[diet]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  compact: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  compactLabel: {
    fontSize: 11,
  },
});
