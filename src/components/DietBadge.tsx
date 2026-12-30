import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DIET_EMOJIS, DIET_LABELS, type Diet } from '@/types/domain';
import { useTheme, type ThemeColors } from '@/lib/theme';

interface DietBadgeProps {
  diet: Diet;
  compact?: boolean;
}

export function DietBadge({ diet, compact = false }: DietBadgeProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View
      style={[styles.badge, compact && styles.compact]}
      accessibilityLabel={`Diet: ${DIET_LABELS[diet]}`}
    >
      <Text style={[styles.emoji, compact && styles.compactEmoji]}>
        {DIET_EMOJIS[diet]}
      </Text>
      <Text style={[styles.label, compact && styles.compactLabel]}>
        {DIET_LABELS[diet]}
      </Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
      alignSelf: 'flex-start',
    },
    compact: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      gap: 4,
    },
    emoji: {
      fontSize: 13,
    },
    compactEmoji: {
      fontSize: 12,
    },
    label: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    compactLabel: {
      fontSize: 11,
    },
  });
