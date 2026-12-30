import React, { useMemo, useState, useSyncExternalStore } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/lib/authContext';
import {
  getNotificationsPref,
  getVideoQualityPref,
  setNotificationsPref,
  setVideoQualityPref,
  type ThemeModePreference,
  type VideoQualityPreference,
} from '@/lib/storage';
import { deleteAccount, signOut } from '@/services/authService';
import { clearMediaUrlCache } from '@/services/mediaService';
import { registerPushToken, unregisterPushToken } from '@/services/syncService';
import { uploadQueue } from '@/services/uploadQueue';
import { useTheme, type ThemeColors } from '@/lib/theme';

const THEME_OPTIONS: Array<{
  mode: ThemeModePreference;
  label: string;
  icon: 'phone-portrait-outline' | 'sunny-outline' | 'moon-outline';
}> = [
  { mode: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { mode: 'light', label: 'Light', icon: 'sunny-outline' },
  { mode: 'dark', label: 'Dark', icon: 'moon-outline' },
];

export default function SettingsScreen() {
  const { colors, mode, setMode } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { session, profile } = useAuth();
  const userId = session?.user?.id ?? '';

  const [notifEnabled, setNotifEnabled] = useState(getNotificationsPref());
  const [videoQuality, setVideoQuality] = useState<VideoQualityPreference>(getVideoQualityPref());

  const jobs = useSyncExternalStore(
    uploadQueue.subscribe,
    uploadQueue.getSnapshot,
    uploadQueue.getSnapshot,
  );

  async function toggleNotifications(next: boolean) {
    setNotifEnabled(next);
    setNotificationsPref(next);
    if (!userId) return;
    if (next) {
      await registerPushToken(userId);
    } else {
      await unregisterPushToken(userId);
    }
  }

  function changeVideoQuality(next: VideoQualityPreference) {
    setVideoQuality(next);
    setVideoQualityPref(next);
  }

  function handleSignOut() {
    Alert.alert('Sign out?', 'Your offline cache will be cleared from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  function handleDeleteAccount() {
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your profile, recipes, categories, and queued videos. Members keep copies they already saved.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Forever',
          style: 'destructive',
          onPress: () => {
            Alert.alert('Final confirmation', 'This cannot be undone.', [
              { text: 'Keep Account', style: 'cancel' },
              {
                text: 'Yes, Delete',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await deleteAccount();
                  } catch (err) {
                    Alert.alert('Error', err instanceof Error ? err.message : 'Failed to delete account');
                  }
                },
              },
            ]);
          },
        },
      ],
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.profileName}>{profile?.display_name || 'Family Member'}</Text>
        <Text style={styles.muted}>{session?.user?.email}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Appearance</Text>
        <Text style={styles.muted}>Choose Light, Dark, or match your phone&apos;s theme.</Text>
        <View style={styles.themeRow}>
          {THEME_OPTIONS.map((opt) => {
            const active = mode === opt.mode;
            return (
              <Pressable
                key={opt.mode}
                onPress={() => setMode(opt.mode)}
                style={[styles.themeBtn, active && styles.themeBtnActive]}
                accessibilityLabel={`Theme: ${opt.label}`}
              >
                <Ionicons
                  name={opt.icon}
                  size={16}
                  color={active ? '#FFFFFF' : colors.text}
                />
                <Text style={[styles.qText, active && styles.qTextActive]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Preferences</Text>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>New recipe notifications</Text>
            <Text style={styles.muted}>Notify me only when a new recipe is shared (never edits)</Text>
          </View>
          <Switch
            value={notifEnabled}
            onValueChange={(v) => void toggleNotifications(v)}
            trackColor={{ false: colors.surfaceAlt, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={styles.divider} />

        <Text style={styles.rowTitle}>Video upload quality</Text>
        <Text style={styles.muted}>
          720p shrinks long cooking videos to ~15 MB/min so they upload faster and use less server storage.
        </Text>
        <View style={styles.qualityRow}>
          <Pressable
            onPress={() => changeVideoQuality('720p')}
            style={[styles.qBtn, videoQuality === '720p' && styles.qBtnActive]}
          >
            <Text style={[styles.qText, videoQuality === '720p' && styles.qTextActive]}>
              720p Compressed
            </Text>
          </Pressable>
          <Pressable
            onPress={() => changeVideoQuality('original')}
            style={[styles.qBtn, videoQuality === 'original' && styles.qBtnActive]}
          >
            <Text style={[styles.qText, videoQuality === 'original' && styles.qTextActive]}>
              Original Quality
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.cardTitle}>Upload Queue ({jobs.length})</Text>
          {jobs.some((j) => j.status === 'completed') ? (
            <Pressable onPress={() => uploadQueue.clearCompleted()}>
              <Text style={styles.link}>Clear done</Text>
            </Pressable>
          ) : null}
        </View>
        {jobs.length === 0 ? (
          <Text style={styles.muted}>No active or recent uploads.</Text>
        ) : (
          jobs.slice(-5).map((j) => (
            <View key={j.id} style={styles.jobRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>{j.fileName}</Text>
                <Text style={styles.muted}>
                  {j.status.toUpperCase()} · {Math.round(j.progress * 100)}%
                  {j.error ? ` · ${j.error}` : ''}
                </Text>
              </View>
              {j.status === 'failed' ? (
                <Pressable style={styles.retryBtn} onPress={() => uploadQueue.retryJob(j.id)}>
                  <Text style={styles.retryText}>Retry</Text>
                </Pressable>
              ) : null}
            </View>
          ))
        )}
      </View>

      <Pressable
        style={styles.outlineBtn}
        onPress={() => {
          clearMediaUrlCache();
          Alert.alert('Cache cleared', 'Signed media URLs will refresh on next view.');
        }}
      >
        <Text style={styles.outlineText}>Refresh Cached Media Links</Text>
      </Pressable>

      <Pressable style={styles.outlineBtn} onPress={handleSignOut}>
        <Text style={styles.outlineText}>Sign Out</Text>
      </Pressable>

      <Pressable style={styles.dangerBtn} onPress={handleDeleteAccount}>
        <Text style={styles.dangerText}>Delete Account</Text>
      </Pressable>
    </ScrollView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 16, gap: 14, paddingBottom: 40 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 10,
    },
    profileName: { fontSize: 20, fontWeight: '800', color: colors.text },
    cardTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    rowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
    muted: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
    themeRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
    themeBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    themeBtnActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primaryDark,
    },
    qualityRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
    qBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      backgroundColor: colors.bg,
    },
    qBtnActive: { backgroundColor: colors.primary, borderColor: colors.primaryDark },
    qText: { fontSize: 13, fontWeight: '700', color: colors.text },
    qTextActive: { color: '#FFFFFF' },
    link: { color: colors.primaryDark, fontWeight: '700', fontSize: 13 },
    jobRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingTop: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    retryBtn: {
      backgroundColor: colors.danger,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    retryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
    outlineBtn: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
    },
    outlineText: { fontSize: 14, fontWeight: '700', color: colors.text },
    dangerBtn: {
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.danger,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
    },
    dangerText: { fontSize: 14, fontWeight: '700', color: colors.danger },
  });
