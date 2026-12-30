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
import { createGroup } from '@/services/groupService';
import { QUERY_KEYS } from '@/services/syncService';
import {
  DIET_LIMIT_LABELS,
  type ContributionMode,
  type DietLimit,
} from '@/types/domain';
import { useTheme, type ThemeColors } from '@/lib/theme';

const DIET_LIMITS: DietLimit[] = ['any', 'veg', 'veg_egg'];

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
      Alert.alert('Name required', 'Enter a name such as "Family" or "Veg Friends".');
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
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <Text style={styles.label}>Group Name</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Family, Veg Friends"
          placeholderTextColor={colors.textMuted}
          value={name}
          onChangeText={setName}
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Diet Limit (enforced for every member)</Text>
        <Text style={styles.sub}>
          A Veg-only group never shows Egg or Non-Veg recipes, even if someone selects &quot;All my recipes&quot;.
        </Text>
        {DIET_LIMITS.map((limit) => {
          const active = dietLimit === limit;
          return (
            <Pressable
              key={limit}
              style={[styles.option, active && styles.optionActive]}
              onPress={() => setDietLimit(limit)}
            >
              <Text style={[styles.optionText, active && styles.optionTextActive]}>
                {DIET_LIMIT_LABELS[limit]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Who can add recipes?</Text>
        <Pressable
          style={[styles.option, contributions === 'everyone' && styles.optionActive]}
          onPress={() => setContributions('everyone')}
        >
          <Text style={[styles.optionText, contributions === 'everyone' && styles.optionTextActive]}>
            Everyone in the group
          </Text>
        </Pressable>
        <Pressable
          style={[styles.option, contributions === 'owner_only' && styles.optionActive]}
          onPress={() => setContributions('owner_only')}
        >
          <Text style={[styles.optionText, contributions === 'owner_only' && styles.optionTextActive]}>
            Only me (broadcast cookbook)
          </Text>
        </Pressable>
      </View>

      <Pressable
        style={[styles.createBtn, saving && { opacity: 0.65 }]}
        disabled={saving}
        onPress={() => void handleCreate()}
      >
        <Text style={styles.createBtnText}>{saving ? 'Creating…' : 'Create Group'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 16, gap: 14 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 10,
    },
    label: { fontSize: 15, fontWeight: '800', color: colors.text },
    sub: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 15,
      backgroundColor: colors.bg,
      color: colors.text,
    },
    option: {
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    optionActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    optionText: { fontSize: 14, fontWeight: '700', color: colors.text },
    optionTextActive: { color: colors.primaryDark },
    createBtn: {
      backgroundColor: colors.primary,
      borderRadius: 14,
      paddingVertical: 15,
      alignItems: 'center',
    },
    createBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  });
