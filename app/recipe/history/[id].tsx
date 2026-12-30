import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchRecipeRevisions, restoreRevision } from '@/services/recipeService';
import { QUERY_KEYS } from '@/services/syncService';
import { formatDietLabel, type RecipeRevision } from '@/types/domain';
import { useTheme, type ThemeColors } from '@/lib/theme';

export default function RecipeHistoryScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const { data: revisions = [], isLoading } = useQuery({
    queryKey: QUERY_KEYS.recipeRevisions(id ?? ''),
    queryFn: () => fetchRecipeRevisions(id!),
    enabled: Boolean(id),
  });

  function confirmRestore(rev: RecipeRevision) {
    Alert.alert(
      `Restore version ${rev.version}?`,
      'This creates a new version with the old content so nothing is ever lost.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          onPress: async () => {
            setRestoringId(rev.id);
            try {
              await restoreRevision(rev.id);
              await Promise.all([
                qc.invalidateQueries({ queryKey: QUERY_KEYS.recipeDetail(id!) }),
                qc.invalidateQueries({ queryKey: QUERY_KEYS.recipeRevisions(id!) }),
                qc.invalidateQueries({ queryKey: QUERY_KEYS.recipes }),
              ]);
              router.back();
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Restore failed');
            } finally {
              setRestoringId(null);
            }
          },
        },
      ],
    );
  }

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.list}
      data={revisions}
      keyExtractor={(r) => r.id}
      renderItem={({ item, index }) => (
        <View style={styles.card}>
          <View style={styles.topRow}>
            <Text style={styles.version}>
              Version {item.version} {index === 0 ? '(Current)' : ''}
            </Text>
            <Text style={styles.date}>
              {new Date(item.created_at).toLocaleString()}
            </Text>
          </View>
          <Text style={styles.editor}>
            Edited by {item.edited_by_name || 'Family Member'}
          </Text>
          <Text style={styles.summary}>
            {item.snapshot.title} · {formatDietLabel(item.snapshot.diet)} ·{' '}
            {item.snapshot.sections.length} section
            {item.snapshot.sections.length === 1 ? '' : 's'}
          </Text>
          {index > 0 ? (
            <Pressable
              style={styles.restoreBtn}
              disabled={restoringId === item.id}
              onPress={() => confirmRestore(item)}
            >
              <Text style={styles.restoreText}>
                {restoringId === item.id ? 'Restoring…' : 'Restore this version'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}
    />
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
    list: { padding: 16, gap: 12 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 6,
    },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    version: { fontSize: 16, fontWeight: '800', color: colors.text },
    date: { fontSize: 11, color: colors.textMuted },
    editor: { fontSize: 13, fontWeight: '600', color: colors.primaryDark },
    summary: { fontSize: 13, color: colors.textMuted },
    restoreBtn: {
      marginTop: 6,
      backgroundColor: colors.primarySoft,
      borderRadius: 10,
      paddingVertical: 9,
      alignItems: 'center',
    },
    restoreText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  });
