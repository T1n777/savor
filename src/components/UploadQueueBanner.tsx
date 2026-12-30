import React, { useMemo, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeepAwake } from 'expo-keep-awake';
import { Ionicons } from '@expo/vector-icons';
import { uploadQueue, type UploadJob } from '@/services/uploadQueue';
import { useTheme, type ThemeColors } from '@/lib/theme';

function KeepAwakeActive() {
  useKeepAwake();
  return null;
}

export function UploadQueueBanner() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const jobs = useSyncExternalStore(
    uploadQueue.subscribe,
    uploadQueue.getSnapshot,
    uploadQueue.getSnapshot,
  );

  const activeJobs = jobs.filter(
    (j) => j.status === 'queued' || j.status === 'preparing' || j.status === 'uploading',
  );
  const failedJobs = jobs.filter((j) => j.status === 'failed');

  if (activeJobs.length === 0 && failedJobs.length === 0) {
    return null;
  }

  const current: UploadJob = activeJobs[0] ?? failedJobs[0];
  const pct = Math.round(current.progress * 100);

  return (
    <View style={[styles.outer, { paddingTop: Math.max(8, insets.top + 6) }]}>
      <View
        style={[
          styles.pill,
          failedJobs.length > 0 && activeJobs.length === 0 && styles.errorPill,
        ]}
      >
        {activeJobs.length > 0 ? <KeepAwakeActive /> : null}
        <Ionicons
          name={activeJobs.length > 0 ? 'cloud-upload-outline' : 'warning-outline'}
          size={18}
          color={activeJobs.length > 0 ? colors.info : colors.danger}
        />
        <View style={styles.textWrap}>
          <Text style={styles.title} numberOfLines={1}>
            {activeJobs.length > 0
              ? current.status === 'preparing'
                ? `Preparing ${current.fileName}…`
                : `Uploading ${current.fileName} · ${pct}%`
              : `Upload paused: ${current.fileName}`}
          </Text>
          {activeJobs.length > 0 ? (
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.max(4, pct)}%` }]} />
            </View>
          ) : (
            <Text style={styles.sub} numberOfLines={1}>
              {current.error || 'Tap retry to resume from last chunk'}
            </Text>
          )}
        </View>
        {activeJobs.length === 0 && failedJobs.length > 0 ? (
          <Pressable
            style={styles.retryBtn}
            onPress={() => uploadQueue.retryJob(current.id)}
          >
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    outer: {
      paddingHorizontal: 16,
      paddingBottom: 4,
      backgroundColor: colors.bg,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 11,
      borderRadius: 999,
    },
    errorPill: {
      backgroundColor: colors.dangerSoft,
    },
    textWrap: {
      flex: 1,
      gap: 4,
    },
    title: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    sub: {
      fontSize: 11,
      color: colors.danger,
    },
    track: {
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.surfaceAlt,
      overflow: 'hidden',
    },
    fill: {
      height: 4,
      backgroundColor: colors.primary,
    },
    retryBtn: {
      backgroundColor: colors.dangerContainer,
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: 999,
    },
    retryText: {
      color: colors.onDangerContainer,
      fontSize: 12,
      fontWeight: '800',
    },
  });
