import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { createGroup } from '@/services/groupService';
import { QUERY_KEYS } from '@/services/syncService';
import { M3ScreenHeader, M3SegmentedRow } from '@/components/M3Primitives';
import {
  DIET_LIMIT_LABELS,
  type ContributionMode,
  type DietLimit,
} from '@/types/domain';
import { getM3GroupRadius, useTheme, type ThemeColors } from '@/lib/theme';

const DIET_LIMITS: DietLimit[] = ['any', 'veg', 'veg_egg'];

const CONTRIBUTION_OPTIONS: Array<{ value: ContributionMode; label: string }> = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'owner_only', label: 'Only Me' },
];

export default function NewGroupScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [dietLimit, setDietLimit] = useState<DietLimit>('any');
  const [contributions, setContributions] = useState<ContributionMode>('everyone');
  const [saving, setSaving] = useState(false);

  async function handleCreate() {
    if (!name.trim()) {
      Alert.alert('Name required', 'Enter a name for your group.');
      return;
    }
    setSaving(true);
    try {
      const groupId = await createGroup(name, dietLimit, contributions);
      await qc.invalidateQueries({ queryKey: QUERY_KEYS.groups });
      router.replace(`/group/${groupId}`);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not create group');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <M3ScreenHeader
        title="New Group"
        subtitle="Set diet guardrails and sharing rules"
        onBack={() => router.back()}
        compact
      />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.eyebrow}>GROUP NAME</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Family, Close Friends, Weekend Bakers"
            placeholderTextColor={colors.textMuted}
            value={name}
            onChangeText={setName}
          />
        </View>

        <Text style={styles.sectionHeading}>Diet Limit</Text>
        <Text style={styles.sub}>
          Enforced for every member. A Veg-only group never shows Egg or Non-Veg recipes, even if someone selects &quot;All my recipes&quot;.
        </Text>
        <View style={styles.stackGroup}>
          {DIET_LIMITS.map((limit, idx) => {
            const active = dietLimit === limit;
            return (
              <Pressable
                key={limit}
                style={[
                  styles.optionTile,
                  getM3GroupRadius(idx, DIET_LIMITS.length, 26, 6),
                  active && styles.optionTileActive,
                ]}
                onPress={() => setDietLimit(limit)}
              >
                <Text
                  style={[
                    styles.optionText,
                    active && styles.optionTextActive,
                  ]}
                >
                  {DIET_LIMIT_LABELS[limit]}
                </Text>
                <View
                  style={[
                    styles.radioCircle,
                    active && styles.radioCircleActive,
                  ]}
                >
                  {active ? (
                    <Ionicons
                      name="checkmark"
                      size={14}
                      color={colors.onPrimary}
                    />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.eyebrow}>WHO CAN ADD RECIPES</Text>
          <M3SegmentedRow
            options={CONTRIBUTION_OPTIONS}
            value={contributions}
            onChange={setContributions}
          />
        </View>

        <Pressable
          style={[styles.createBtn, saving && { opacity: 0.65 }]}
          disabled={saving}
          onPress={() => void handleCreate()}
        >
          <Text style={styles.createBtnText}>
            {saving ? 'Creating…' : 'Create Group'}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 42, gap: 14 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 26,
      padding: 18,
      gap: 10,
    },
    eyebrow: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.9,
      color: colors.textMuted,
    },
    sectionHeading: {
      fontSize: 20,
      fontWeight: '800',
      letterSpacing: -0.4,
      color: colors.text,
      paddingHorizontal: 4,
      marginTop: 4,
    },
    sub: {
      fontSize: 13,
      color: colors.textMuted,
      lineHeight: 19,
      paddingHorizontal: 4,
      marginTop: -6,
    },
    input: {
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 13,
      fontSize: 15,
      backgroundColor: colors.surfaceLow,
      color: colors.text,
    },
    stackGroup: { gap: 3.5 },
    optionTile: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 16,
      backgroundColor: colors.surface,
    },
    optionTileActive: {
      backgroundColor: colors.surfaceAlt,
    },
    optionText: { fontSize: 15, fontWeight: '700', color: colors.text },
    optionTextActive: { fontWeight: '800' },
    radioCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.surfaceHighest,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioCircleActive: {
      backgroundColor: colors.primary,
    },
    createBtn: {
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingVertical: 16,
      alignItems: 'center',
      marginTop: 6,
    },
    createBtnText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
  });
