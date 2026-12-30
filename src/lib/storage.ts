export interface SyncKeyValueStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

class MemoryStorage implements SyncKeyValueStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

let resolvedStorage: SyncKeyValueStorage | null = null;

function resolveStorage(): SyncKeyValueStorage {
  if (resolvedStorage) return resolvedStorage;

  try {
    // Dynamically require so Node/Vitest never tries to load native Nitro modules.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mmkvMod = require('react-native-mmkv') as typeof import('react-native-mmkv');
    const instance = mmkvMod.createMMKV({ id: 'savor' });
    resolvedStorage = {
      getItem: (key) => instance.getString(key) ?? null,
      setItem: (key, value) => instance.set(key, value),
      removeItem: (key) => {
        instance.remove(key);
      },
    };
    return resolvedStorage;
  } catch {
    resolvedStorage = new MemoryStorage();
    return resolvedStorage;
  }
}

export const kvStorage: SyncKeyValueStorage = {
  getItem: (key) => resolveStorage().getItem(key),
  setItem: (key, value) => resolveStorage().setItem(key, value),
  removeItem: (key) => resolveStorage().removeItem(key),
};

export function createMemoryStorage(): SyncKeyValueStorage {
  return new MemoryStorage();
}

export type VideoQualityPreference = '720p' | 'original';
export type ThemeModePreference = 'system' | 'light' | 'dark';
export type ThemeAccentPreference =
  | 'monochrome'
  | 'terracotta'
  | 'sage'
  | 'lavender';

export const PREF_KEYS = {
  videoQuality: 'pref_video_quality',
  notificationsEnabled: 'pref_notifications_enabled',
  themeMode: 'pref_theme_mode',
  themeAccent: 'pref_theme_accent',
  lastSyncedAt: 'sync_last_synced_at',
  uploadQueue: 'upload_queue_v1',
  recipeDraftPrefix: 'draft_recipe_',
} as const;

export function getThemeModePref(): ThemeModePreference {
  const raw = kvStorage.getItem(PREF_KEYS.themeMode);
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

export function setThemeModePref(mode: ThemeModePreference): void {
  kvStorage.setItem(PREF_KEYS.themeMode, mode);
}

export function getThemeAccentPref(): ThemeAccentPreference {
  const raw = kvStorage.getItem(PREF_KEYS.themeAccent);
  if (
    raw === 'monochrome' ||
    raw === 'terracotta' ||
    raw === 'sage' ||
    raw === 'lavender'
  ) {
    return raw;
  }
  return 'monochrome';
}

export function setThemeAccentPref(accent: ThemeAccentPreference): void {
  kvStorage.setItem(PREF_KEYS.themeAccent, accent);
}

export function getVideoQualityPref(): VideoQualityPreference {
  const raw = kvStorage.getItem(PREF_KEYS.videoQuality);
  return raw === 'original' ? 'original' : '720p';
}

export function setVideoQualityPref(value: VideoQualityPreference): void {
  kvStorage.setItem(PREF_KEYS.videoQuality, value);
}

export function getNotificationsPref(): boolean {
  return kvStorage.getItem(PREF_KEYS.notificationsEnabled) !== 'false';
}

export function setNotificationsPref(enabled: boolean): void {
  kvStorage.setItem(PREF_KEYS.notificationsEnabled, enabled ? 'true' : 'false');
}

export function getLastSyncedAt(): string | null {
  return kvStorage.getItem(PREF_KEYS.lastSyncedAt);
}

export function setLastSyncedAt(iso: string | null): void {
  if (iso) {
    kvStorage.setItem(PREF_KEYS.lastSyncedAt, iso);
  } else {
    kvStorage.removeItem(PREF_KEYS.lastSyncedAt);
  }
}
