import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import type {
  IngredientItem,
  RecipeDetail,
  StepItem,
  TextItem,
} from '@/types/domain';
import { getM3GroupRadius, useTheme, type ThemeColors } from '@/lib/theme';

interface CookingModeModalProps {
  visible: boolean;
  recipe: RecipeDetail;
  onClose: () => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CookingModeModal({
  visible,
  recipe,
  onClose,
}: CookingModeModalProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? <CookingModeContent recipe={recipe} onClose={onClose} /> : null}
    </Modal>
  );
}

function CookingModeContent({
  recipe,
  onClose,
}: {
  recipe: RecipeDetail;
  onClose: () => void;
}) {
  useKeepAwake();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [checkedIngredients, setCheckedIngredients] = useState<Record<string, boolean>>({});
  const [activeTimerKey, setActiveTimerKey] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  useEffect(() => {
    if (!activeTimerKey || secondsLeft <= 0) return;
    const handle = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(handle);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(handle);
  }, [activeTimerKey, secondsLeft]);

  function startTimer(key: string, durationSec: number) {
    setActiveTimerKey(key);
    setSecondsLeft(durationSec);
  }

  return (
    <View style={styles.container}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.awakePill}>
            <View style={styles.awakeDot} />
            <Text style={styles.eyebrow}>COOKING MODE · SCREEN AWAKE</Text>
          </View>
          <Text style={styles.title} numberOfLines={2}>
            {recipe.title}
          </Text>
        </View>
        <Pressable onPress={onClose} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
      </View>

      {activeTimerKey ? (
        <View style={styles.timerCard}>
          <Ionicons name="timer-outline" size={22} color={colors.heroText} />
          <Text style={styles.timerText}>
            {secondsLeft > 0 ? formatTimer(secondsLeft) : 'Timer done!'}
          </Text>
          <Pressable
            style={styles.stopPill}
            onPress={() => {
              setActiveTimerKey(null);
              setSecondsLeft(0);
            }}
          >
            <Text style={styles.timerDismiss}>Stop</Text>
          </Pressable>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.content}>
        {recipe.sections.map((section) => (
          <View key={section.id} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>

            {section.kind === 'ingredients' ? (
              <View style={styles.stackGroup}>
                {(section.items as IngredientItem[]).map((item, idx) => {
                  const key = `${section.id}-${idx}`;
                  const checked = Boolean(checkedIngredients[key]);
                  return (
                    <Pressable
                      key={key}
                      onPress={() =>
                        setCheckedIngredients((prev) => ({
                          ...prev,
                          [key]: !prev[key],
                        }))
                      }
                      style={[
                        styles.ingredientTile,
                        getM3GroupRadius(idx, section.items.length, 26, 6),
                        checked && styles.ingredientTileChecked,
                      ]}
                    >
                      <View
                        style={[
                          styles.checkCircle,
                          checked && styles.checkCircleActive,
                        ]}
                      >
                        {checked ? (
                          <Ionicons
                            name="checkmark"
                            size={16}
                            color={colors.onPrimary}
                          />
                        ) : null}
                      </View>
                      <Text style={[styles.largeText, checked && styles.checkedText]}>
                        {[item.qty, item.unit, item.name].filter(Boolean).join(' ')}
                        {item.note ? ` (${item.note})` : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {section.kind === 'steps' ? (
              <View style={styles.stackGroup}>
                {(section.items as StepItem[]).map((step, idx) => {
                  const key = `${section.id}-${idx}`;
                  return (
                    <View
                      key={key}
                      style={[
                        styles.stepCard,
                        getM3GroupRadius(idx, section.items.length, 26, 6),
                      ]}
                    >
                      <View style={styles.stepHeader}>
                        <View style={styles.stepNumPill}>
                          <Text style={styles.stepNum}>Step {idx + 1}</Text>
                        </View>
                        {step.timer_sec && step.timer_sec > 0 ? (
                          <Pressable
                            style={styles.startTimerBtn}
                            onPress={() => startTimer(key, step.timer_sec!)}
                          >
                            <Ionicons
                              name="timer-outline"
                              size={15}
                              color={colors.onPrimary}
                            />
                            <Text style={styles.startTimerText}>
                              {formatTimer(step.timer_sec)}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <Text style={styles.largeText}>{step.text}</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {section.kind === 'text' ? (
              <View style={styles.stackGroup}>
                {(section.items as TextItem[]).map((t, idx) => (
                  <View
                    key={`${section.id}-${idx}`}
                    style={[
                      styles.stepCard,
                      getM3GroupRadius(idx, section.items.length, 26, 6),
                    ]}
                  >
                    <Text style={styles.largeText}>{t.text}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingHorizontal: 18,
      paddingTop: 52,
      paddingBottom: 14,
      gap: 12,
    },
    awakePill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      backgroundColor: colors.surface,
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 999,
    },
    awakeDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: '#4ADE80',
    },
    eyebrow: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.9,
    },
    title: {
      color: colors.text,
      fontSize: 28,
      fontWeight: '800',
      letterSpacing: -0.6,
      marginTop: 4,
    },
    closeBtn: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    timerCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginHorizontal: 18,
      marginBottom: 8,
      backgroundColor: colors.heroBg,
      borderRadius: 999,
      paddingHorizontal: 18,
      paddingVertical: 12,
    },
    timerText: {
      flex: 1,
      fontSize: 24,
      fontWeight: '800',
      color: colors.heroText,
      fontVariant: ['tabular-nums'],
    },
    stopPill: {
      backgroundColor: colors.dangerContainer,
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 999,
    },
    timerDismiss: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.onDangerContainer,
    },
    content: {
      padding: 18,
      gap: 24,
      paddingBottom: 60,
    },
    section: {
      gap: 10,
    },
    sectionTitle: {
      color: colors.text,
      fontSize: 22,
      fontWeight: '800',
      letterSpacing: -0.4,
      paddingHorizontal: 4,
    },
    stackGroup: {
      gap: 3.5,
    },
    ingredientTile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    ingredientTileChecked: {
      backgroundColor: colors.surfaceLow,
    },
    checkCircle: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkCircleActive: {
      backgroundColor: colors.primary,
    },
    stepCard: {
      backgroundColor: colors.surface,
      padding: 18,
      gap: 10,
    },
    stepHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    stepNumPill: {
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 999,
    },
    stepNum: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '800',
    },
    startTimerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
    },
    startTimerText: {
      color: colors.onPrimary,
      fontWeight: '800',
      fontSize: 13,
    },
    largeText: {
      flex: 1,
      color: colors.text,
      fontSize: 18,
      lineHeight: 27,
    },
    checkedText: {
      textDecorationLine: 'line-through',
      opacity: 0.48,
    },
  });
