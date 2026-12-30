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
import { useTheme, type ThemeColors } from '@/lib/theme';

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
  const { colors } = useTheme();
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
      <StatusBar style="light" />
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>COOKING MODE · SCREEN STAYS AWAKE</Text>
          <Text style={styles.title} numberOfLines={1}>
            {recipe.title}
          </Text>
        </View>
        <Pressable onPress={onClose} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </Pressable>
      </View>

      {activeTimerKey ? (
        <View style={styles.timerBanner}>
          <Ionicons name="timer-outline" size={22} color="#2C1E16" />
          <Text style={styles.timerText}>
            {secondsLeft > 0 ? formatTimer(secondsLeft) : 'Timer done!'}
          </Text>
          <Pressable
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

            {section.kind === 'ingredients'
              ? (section.items as IngredientItem[]).map((item, idx) => {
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
                      style={styles.ingredientRow}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={26}
                        color={checked ? colors.primary : '#B29F92'}
                      />
                      <Text style={[styles.largeText, checked && styles.checkedText]}>
                        {[item.qty, item.unit, item.name].filter(Boolean).join(' ')}
                        {item.note ? ` (${item.note})` : ''}
                      </Text>
                    </Pressable>
                  );
                })
              : null}

            {section.kind === 'steps'
              ? (section.items as StepItem[]).map((step, idx) => {
                  const key = `${section.id}-${idx}`;
                  return (
                    <View key={key} style={styles.stepCard}>
                      <View style={styles.stepHeader}>
                        <Text style={styles.stepNum}>Step {idx + 1}</Text>
                        {step.timer_sec && step.timer_sec > 0 ? (
                          <Pressable
                            style={styles.startTimerBtn}
                            onPress={() => startTimer(key, step.timer_sec!)}
                          >
                            <Ionicons name="timer-outline" size={16} color="#FFFFFF" />
                            <Text style={styles.startTimerText}>
                              {formatTimer(step.timer_sec)}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <Text style={styles.largeText}>{step.text}</Text>
                    </View>
                  );
                })
              : null}

            {section.kind === 'text'
              ? (section.items as TextItem[]).map((t, idx) => (
                  <Text key={`${section.id}-${idx}`} style={styles.largeText}>
                    {t.text}
                  </Text>
                ))
              : null}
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
      backgroundColor: '#1E1612',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingTop: 52,
      paddingBottom: 16,
      gap: 12,
      borderBottomWidth: 1,
      borderBottomColor: '#3B2B23',
    },
    eyebrow: {
      color: '#F3B49B',
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 1,
    },
    title: {
      color: '#FFFFFF',
      fontSize: 22,
      fontWeight: '800',
      marginTop: 2,
    },
    closeBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: '#3B2B23',
      alignItems: 'center',
      justifyContent: 'center',
    },
    timerBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: '#FDE68A',
      paddingHorizontal: 20,
      paddingVertical: 12,
    },
    timerText: {
      flex: 1,
      fontSize: 22,
      fontWeight: '800',
      color: '#2C1E16',
      fontVariant: ['tabular-nums'],
    },
    timerDismiss: {
      fontSize: 15,
      fontWeight: '700',
      color: '#B91C1C',
    },
    content: {
      padding: 20,
      gap: 24,
      paddingBottom: 60,
    },
    section: {
      gap: 12,
    },
    sectionTitle: {
      color: '#F3B49B',
      fontSize: 20,
      fontWeight: '800',
    },
    ingredientRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 6,
    },
    stepCard: {
      backgroundColor: '#2B201A',
      borderRadius: 14,
      padding: 16,
      gap: 10,
    },
    stepHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    stepNum: {
      color: '#F3B49B',
      fontSize: 15,
      fontWeight: '800',
    },
    startTimerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
    },
    startTimerText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: 13,
    },
    largeText: {
      flex: 1,
      color: '#FFF8F1',
      fontSize: 19,
      lineHeight: 28,
    },
    checkedText: {
      textDecorationLine: 'line-through',
      opacity: 0.5,
    },
  });
