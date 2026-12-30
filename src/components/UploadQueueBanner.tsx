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
    <View
      style={[
        styles.banner,
        { paddingTop: Math.max(9, insets.top + 6) },
        failedJobs.length > 0 && activeJobs.length === 0 && styles.errorBanner,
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
              : `Uploading ${current.fileName} (${pct}%)`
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
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.infoSoft,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    errorBanner: {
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
      fontSize: 12,
      color: colors.danger,
    },
    track: {
      height: 4,
      borderRadius: 2,
      backgroundColor: 'rgba(128,128,128,0.25)',
      overflow: 'hidden',
    },
    fill: {
      height: 4,
      backgroundColor: colors.info,
    },
    retryBtn: {
      backgroundColor: colors.danger,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
    },
    retryText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
  });
