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
  type ThemeAccentPreference,
  type ThemeModePreference,
  type VideoQualityPreference,
} from '@/lib/storage';
import { deleteAccount, signOut } from '@/services/authService';
import { clearMediaUrlCache } from '@/services/mediaService';
import { registerPushToken, unregisterPushToken } from '@/services/syncService';
import { uploadQueue } from '@/services/uploadQueue';
import {
  M3HeroCard,
  M3ScreenHeader,
  M3SegmentedRow,
  type SegmentedOption,
} from '@/components/M3Primitives';
import {
  ACCENT_SEEDS,
  getM3GroupRadius,
  useTheme,
  type ThemeColors,
} from '@/lib/theme';

const THEME_OPTIONS: Array<SegmentedOption<ThemeModePreference>> = [
  { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
];

const QUALITY_OPTIONS: Array<SegmentedOption<VideoQualityPreference>> = [
  { value: '720p', label: '720p Smart' },
  { value: 'original', label: 'Original' },
];

const ACCENT_KEYS: ThemeAccentPreference[] = [
  'monochrome',
  'terracotta',
  'sage',
  'lavender',
];

export default function SettingsScreen() {
  const { colors, mode, accent, setMode, setAccent } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { session, profile } = useAuth();
  const userId = session?.user?.id ?? '';

  const [notifEnabled, setNotifEnabled] = useState(getNotificationsPref());
  const [videoQuality, setVideoQuality] = useState<VideoQualityPreference>(
    getVideoQualityPref(),
  );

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
    Alert.alert(
      'Sign out?',
      'Your offline cache will be cleared from this phone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
      ],
    );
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
                    Alert.alert(
                      'Error',
                      err instanceof Error ? err.message : 'Failed to delete account',
                    );
                  }
                },
              },
            ]);
          },
        },
      ],
    );
  }

  const displayName = profile?.display_name || 'Family Member';

  return (
    <View style={styles.container}>
      <M3ScreenHeader
        title="Settings"
        subtitle="Account, Material 3 appearance & media sync"
      />

      <ScrollView contentContainerStyle={styles.content}>
        {/* ii-tools-inspired M3 Hero Profile Card */}
        <M3HeroCard>
          <View style={styles.heroTopRow}>
            <View style={styles.heroAvatar}>
              <Ionicons name="person" size={22} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroName} numberOfLines={1}>
                {displayName}
              </Text>
              <Text style={styles.heroEmail} numberOfLines={1}>
                {session?.user?.email || 'Signed in with Google'}
              </Text>
            </View>
          </View>

          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>Connected · Realtime family sync active</Text>
          </View>

          <View style={styles.heroActions}>
            <Pressable style={styles.heroDashedBtn} onPress={handleSignOut}>
              <Ionicons name="log-out-outline" size={17} color={colors.heroText} />
              <Text style={styles.heroDashedText}>Sign Out</Text>
            </Pressable>
            <Pressable style={styles.heroDangerBtn} onPress={handleDeleteAccount}>
              <Ionicons name="trash-outline" size={17} color={colors.onDangerContainer} />
              <Text style={styles.heroDangerText}>Delete Account</Text>
            </Pressable>
          </View>
        </M3HeroCard>

        {/* Appearance Section */}
        <Text style={styles.sectionHeading}>Appearance</Text>
        <View style={styles.stackGroup}>
          <View style={[styles.tile, getM3GroupRadius(0, 2, 26, 6)]}>
            <View style={styles.tileRow}>
              <View style={styles.leadingCircle}>
                <Ionicons name="contrast-outline" size={20} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tileTitle}>Theme mode</Text>
                <Text style={styles.tileSub}>
                  Follow your system dark mode or lock Light / Dark
                </Text>
              </View>
            </View>
            <M3SegmentedRow
              options={THEME_OPTIONS}
              value={mode}
              onChange={setMode}
            />
          </View>

          <View style={[styles.tile, getM3GroupRadius(1, 2, 26, 6)]}>
            <View style={styles.tileRow}>
              <View style={styles.leadingCircle}>
                <Ionicons name="color-palette-outline" size={20} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tileTitle}>Material You palette</Text>
                <Text style={styles.tileSub}>
                  Tonal accent seed across buttons, pills, and hero cards
                </Text>
              </View>
            </View>
            <View style={styles.paletteRow}>
              {ACCENT_KEYS.map((key) => {
                const item = ACCENT_SEEDS[key];
                const active = accent === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setAccent(key)}
                    style={[
                      styles.palettePill,
                      active && styles.palettePillActive,
                    ]}
                    accessibilityLabel={`Palette: ${item.label}`}
                  >
                    <View
                      style={[
                        styles.paletteDot,
                        { backgroundColor: item.swatch },
                      ]}
                    />
                    <Text
                      style={[
                        styles.paletteLabel,
                        active && styles.paletteLabelActive,
                      ]}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Sync & Media Section */}
        <Text style={styles.sectionHeading}>Preferences & Media</Text>
        <View style={styles.stackGroup}>
          <View style={[styles.tile, getM3GroupRadius(0, 3, 26, 6)]}>
            <View style={styles.tileRow}>
              <View style={styles.leadingCircle}>
                <Ionicons name="notifications-outline" size={20} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tileTitle}>New recipe notifications</Text>
                <Text style={styles.tileSub}>
                  Alerts you only when a brand-new recipe is shared to your groups
                </Text>
              </View>
              <Switch
                value={notifEnabled}
                onValueChange={(v) => void toggleNotifications(v)}
                trackColor={{ false: colors.surfaceHighest, true: colors.primary }}
                thumbColor={notifEnabled ? colors.onPrimary : '#FFFFFF'}
              />
            </View>
          </View>

          <View style={[styles.tile, getM3GroupRadius(1, 3, 26, 6)]}>
            <View style={styles.tileRow}>
              <View style={styles.leadingCircle}>
                <Ionicons name="videocam-outline" size={20} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tileTitle}>Video upload quality</Text>
                <Text style={styles.tileSub}>
                  720p shrinks long cooking videos to ~15 MB/min for fast streaming
                </Text>
              </View>
            </View>
            <M3SegmentedRow
              options={QUALITY_OPTIONS}
              value={videoQuality}
              onChange={changeVideoQuality}
            />
          </View>

          <Pressable
            style={[styles.tile, getM3GroupRadius(2, 3, 26, 6)]}
            onPress={() => {
              clearMediaUrlCache();
              Alert.alert(
                'Cache refreshed',
                'Signed media links will refresh automatically on next view.',
              );
            }}
          >
            <View style={styles.tileRow}>
              <View style={styles.leadingCircle}>
                <Ionicons name="refresh-outline" size={20} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tileTitle}>Refresh cached media links</Text>
                <Text style={styles.tileSub}>
                  Re-fetches signed streaming URLs from your media server
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </View>
          </Pressable>
        </View>

        {/* Upload Queue Section */}
        <View style={styles.queueHeader}>
          <Text style={styles.sectionHeading}>Upload Queue ({jobs.length})</Text>
          {jobs.some((j) => j.status === 'completed') ? (
            <Pressable
              onPress={() => uploadQueue.clearCompleted()}
              style={styles.clearPill}
            >
              <Text style={styles.clearPillText}>Clear done</Text>
            </Pressable>
          ) : null}
        </View>

        {jobs.length === 0 ? (
          <View style={[styles.tile, { borderRadius: 26 }]}>
            <View style={styles.tileRow}>
              <View style={styles.leadingCircle}>
                <Ionicons name="cloud-done-outline" size={20} color={colors.textMuted} />
              </View>
              <Text style={styles.tileSub}>No active or recent media uploads.</Text>
            </View>
          </View>
        ) : (
          <View style={styles.stackGroup}>
            {jobs.slice(-5).map((j, idx, arr) => (
              <View
                key={j.id}
                style={[styles.tile, getM3GroupRadius(idx, arr.length, 26, 6)]}
              >
                <View style={styles.tileRow}>
                  <View style={styles.leadingCircle}>
                    <Ionicons
                      name={
                        j.status === 'completed'
                          ? 'checkmark'
                          : j.status === 'failed'
                            ? 'alert'
                            : 'cloud-upload-outline'
                      }
                      size={18}
                      color={colors.text}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tileTitle} numberOfLines={1}>
                      {j.fileName}
                    </Text>
                    <Text style={styles.tileSub}>
                      {j.status.toUpperCase()} · {Math.round(j.progress * 100)}%
                      {j.error ? ` · ${j.error}` : ''}
                    </Text>
                  </View>
                  {j.status === 'failed' ? (
                    <Pressable
                      style={styles.retryBtn}
                      onPress={() => uploadQueue.retryJob(j.id)}
                    >
                      <Text style={styles.retryText}>Retry</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: {
      paddingHorizontal: 18,
      paddingTop: 6,
      paddingBottom: 42,
      gap: 12,
    },
    heroTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    heroAvatar: {
      width: 50,
      height: 50,
      borderRadius: 18,
      backgroundColor: '#141418',
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroName: {
      fontSize: 24,
      fontWeight: '800',
      letterSpacing: -0.5,
      color: colors.heroText,
    },
    heroEmail: {
      fontSize: 13,
      fontStyle: 'italic',
      color: colors.heroMuted,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 7,
      backgroundColor: 'rgba(20, 20, 24, 0.86)',
      paddingHorizontal: 13,
      paddingVertical: 6,
      borderRadius: 999,
    },
    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: '#4ADE80',
    },
    statusText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    heroActions: {
      gap: 8,
      marginTop: 2,
    },
    heroDashedBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 13,
      borderRadius: 999,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: 'rgba(20, 20, 24, 0.35)',
    },
    heroDashedText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.heroText,
    },
    heroDangerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 14,
      borderRadius: 999,
      backgroundColor: colors.dangerContainer,
    },
    heroDangerText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.onDangerContainer,
    },
    sectionHeading: {
      fontSize: 20,
      fontWeight: '800',
      letterSpacing: -0.4,
      color: colors.text,
      marginTop: 8,
      paddingHorizontal: 4,
    },
    stackGroup: {
      gap: 3.5,
    },
    tile: {
      backgroundColor: colors.surface,
      padding: 16,
      gap: 12,
    },
    tileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
    },
    leadingCircle: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
    },
    tileSub: {
      fontSize: 13,
      color: colors.textMuted,
      lineHeight: 18,
    },
    paletteRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    palettePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: colors.surfaceLow,
    },
    palettePillActive: {
      backgroundColor: colors.primarySoft,
    },
    paletteDot: {
      width: 12,
      height: 12,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: 'rgba(128,128,128,0.4)',
    },
    paletteLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textMuted,
    },
    paletteLabelActive: {
      color: colors.onPrimarySoft,
      fontWeight: '800',
    },
    queueHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    clearPill: {
      backgroundColor: colors.surface,
      paddingHorizontal: 13,
      paddingVertical: 6,
      borderRadius: 999,
      marginTop: 8,
    },
    clearPillText: {
      color: colors.text,
      fontWeight: '700',
      fontSize: 12,
    },
    retryBtn: {
      backgroundColor: colors.dangerContainer,
      borderRadius: 999,
      paddingHorizontal: 14,
      paddingVertical: 7,
    },
    retryText: {
      color: colors.onDangerContainer,
      fontSize: 12,
      fontWeight: '800',
    },
  });
