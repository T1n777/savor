import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type ThemeColors } from '@/lib/theme';

export interface M3HeaderAction {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

interface M3ScreenHeaderProps {
  title: string;
  subtitle?: string | null;
  onBack?: () => void;
  actions?: M3HeaderAction[];
  compact?: boolean;
}

export function M3ScreenHeader({
  title,
  subtitle,
  onBack,
  actions = [],
  compact = false,
}: M3ScreenHeaderProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const hasTopNavRow = Boolean(onBack) || actions.length > 0;

  return (
    <View
      style={[
        styles.headerWrap,
        { paddingTop: Math.max(12, insets.top + 8) },
        compact && { paddingBottom: 6 },
      ]}
    >
      {hasTopNavRow && onBack ? (
        <>
          <View style={styles.navRow}>
            <Pressable
              onPress={onBack}
              style={styles.circleBtn}
              hitSlop={8}
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={20} color={colors.text} />
            </Pressable>

            <View style={styles.actionsGroup}>
              {actions.map((a, idx) => (
                <Pressable
                  key={`${a.label}-${idx}`}
                  onPress={a.onPress}
                  style={[
                    styles.circleBtn,
                    a.destructive && styles.circleBtnDanger,
                  ]}
                  hitSlop={8}
                  accessibilityLabel={a.label}
                >
                  <Ionicons
                    name={a.icon}
                    size={19}
                    color={a.destructive ? colors.danger : colors.text}
                  />
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.displayBlock}>
            <Text
              style={[styles.displayTitle, compact && styles.displayTitleCompact]}
              numberOfLines={2}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.displaySubtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </>
      ) : (
        <View style={styles.inlineTopRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.tabDisplayTitle} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.displaySubtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {actions.length > 0 ? (
            <View style={styles.actionsGroup}>
              {actions.map((a, idx) => (
                <Pressable
                  key={`${a.label}-${idx}`}
                  onPress={a.onPress}
                  style={[
                    styles.circleBtn,
                    a.destructive && styles.circleBtnDanger,
                  ]}
                  hitSlop={8}
                  accessibilityLabel={a.label}
                >
                  <Ionicons
                    name={a.icon}
                    size={19}
                    color={a.destructive ? colors.danger : colors.text}
                  />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

interface M3HeroCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * High-contrast Material 3 Expressive hero surface with subtle organic decorative wave blobs
 * (inspired by `dev.ii.tools` hero cards).
 */
export function M3HeroCard({ children, style }: M3HeroCardProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={[styles.heroCard, style]}>
      <View style={styles.heroBlobLarge} pointerEvents="none" />
      <View style={styles.heroBlobSmall} pointerEvents="none" />
      {children}
    </View>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
}

interface M3SegmentedRowProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Stadium-pill Material 3 Expressive segmented toggle (matches `Safe | Faster` in `dev.ii.tools`).
 */
export function M3SegmentedRow<T extends string>({
  options,
  value,
  onChange,
  style,
}: M3SegmentedRowProps<T>) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={[styles.segTrack, style]}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[styles.segPill, active && styles.segPillActive]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            {opt.icon ? (
              <Ionicons
                name={opt.icon}
                size={15}
                color={active ? colors.onPrimary : colors.textMuted}
              />
            ) : null}
            <Text style={[styles.segLabel, active && styles.segLabelActive]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function M3SheetHandle() {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 36,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.surfaceHighest,
        alignSelf: 'center',
        marginBottom: 8,
      }}
    />
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    headerWrap: {
      paddingHorizontal: 18,
      paddingBottom: 10,
      backgroundColor: colors.bg,
      gap: 12,
    },
    navRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    inlineTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    actionsGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    circleBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    circleBtnDanger: {
      backgroundColor: colors.dangerSoft,
    },
    displayBlock: {
      gap: 3,
    },
    displayTitle: {
      fontSize: 34,
      fontWeight: '800',
      letterSpacing: -0.8,
      color: colors.text,
    },
    displayTitleCompact: {
      fontSize: 28,
    },
    tabDisplayTitle: {
      fontSize: 32,
      fontWeight: '800',
      letterSpacing: -0.7,
      color: colors.text,
    },
    displaySubtitle: {
      fontSize: 14,
      fontStyle: 'italic',
      color: colors.textMuted,
    },
    heroCard: {
      backgroundColor: colors.heroBg,
      borderRadius: 28,
      padding: 20,
      overflow: 'hidden',
      position: 'relative',
      gap: 14,
    },
    heroBlobLarge: {
      position: 'absolute',
      right: -38,
      top: -42,
      width: 190,
      height: 190,
      borderRadius: 95,
      backgroundColor: colors.heroBlob,
    },
    heroBlobSmall: {
      position: 'absolute',
      right: 54,
      bottom: -58,
      width: 150,
      height: 150,
      borderRadius: 75,
      backgroundColor: colors.heroBlob,
    },
    segTrack: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceLow,
      borderRadius: 999,
      padding: 4,
      gap: 4,
    },
    segPill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 11,
      paddingHorizontal: 10,
      borderRadius: 999,
    },
    segPillActive: {
      backgroundColor: colors.primary,
    },
    segLabel: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.textMuted,
    },
    segLabelActive: {
      color: colors.onPrimary,
      fontWeight: '800',
    },
  });
