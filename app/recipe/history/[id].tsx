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
import { M3ScreenHeader } from '@/components/M3Primitives';
import { formatDietLabel, type RecipeRevision } from '@/types/domain';
import { getM3GroupRadius, useTheme, type ThemeColors } from '@/lib/theme';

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

  return (
    <View style={styles.container}>
      <M3ScreenHeader
        title="History"
        subtitle={`${revisions.length} saved ${revisions.length === 1 ? 'version' : 'versions'}`}
        onBack={() => router.back()}
        compact
      />

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={revisions}
          keyExtractor={(r) => r.id}
          renderItem={({ item, index }) => (
            <View
              style={[
                styles.card,
                getM3GroupRadius(index, revisions.length, 26, 6),
              ]}
            >
              <View style={styles.topRow}>
                <View style={styles.versionRow}>
                  <Text style={styles.version}>Version {item.version}</Text>
                  {index === 0 ? (
                    <View style={styles.currentBadge}>
                      <Text style={styles.currentBadgeText}>Current</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.date}>
                  {new Date(item.created_at).toLocaleDateString()}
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
      )}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    list: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 36, gap: 3.5 },
    card: {
      backgroundColor: colors.surface,
      padding: 18,
      gap: 6,
    },
    topRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    versionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    version: { fontSize: 17, fontWeight: '800', color: colors.text },
    currentBadge: {
      backgroundColor: colors.primarySoft,
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 999,
    },
    currentBadgeText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.onPrimarySoft,
    },
    date: { fontSize: 12, color: colors.textMuted },
    editor: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
    summary: { fontSize: 13, color: colors.textMuted },
    restoreBtn: {
      marginTop: 8,
      backgroundColor: colors.primarySoft,
      borderRadius: 999,
      paddingVertical: 11,
      alignItems: 'center',
    },
    restoreText: { fontSize: 13, fontWeight: '800', color: colors.onPrimarySoft },
  });
