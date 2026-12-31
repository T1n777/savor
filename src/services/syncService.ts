import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { queryClient } from '@/lib/queryClient';
import {
  getNotificationsPref,
  setLastSyncedAt,
} from '@/lib/storage';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { clearMediaUrlCache } from '@/services/mediaService';
import type { RecipeSummary } from '@/types/domain';

export const QUERY_KEYS = {
  recipes: ['recipes'] as const,
  recipeDetail: (id: string) => ['recipe', id] as const,
  recipeRevisions: (id: string) => ['recipe-revisions', id] as const,
  tags: ['tags'] as const,
  tagUsage: ['tag-usage'] as const,
  groups: ['groups'] as const,
  groupDetail: (id: string) => ['group', id] as const,
  mediaUrls: (ids: string[]) => ['media-urls', ...ids.slice().sort()] as const,
};

/**
 * Evicts cached recipes that are no longer visible (deleted, untagged, diet changed, or removed from group).
 * Safety net because Realtime DELETE / lost-access events are not guaranteed under RLS.
 */
export async function runVisibilityCheck(): Promise<void> {
  const cached = queryClient.getQueryData<RecipeSummary[]>(QUERY_KEYS.recipes);
  if (cached && cached.length > 0) {
    const ids = cached.map((r) => r.id);
    const { data, error } = await supabase.rpc('visible_recipe_ids', {
      p_ids: ids,
    });
    if (!error && Array.isArray(data)) {
      const allowed = new Set(data as string[]);
      const removed = ids.filter((id) => !allowed.has(id));
      if (removed.length > 0) {
        queryClient.setQueryData<RecipeSummary[]>(
          QUERY_KEYS.recipes,
          cached.filter((r) => allowed.has(r.id)),
        );
        for (const id of removed) {
          queryClient.removeQueries({ queryKey: QUERY_KEYS.recipeDetail(id) });
        }
        clearMediaUrlCache();
      }
    }
  }

  await Promise.all([
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.recipes }),
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.groups }),
  ]);
  setLastSyncedAt(new Date().toISOString());
}

export function useRealtimeSync(userId: string | null): void {
  useEffect(() => {
    if (!userId || !isSupabaseConfigured()) return;

    const channel = supabase
      .channel(`family-sync-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recipes' }, () => {
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.recipes });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recipe_sections' }, (payload) => {
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.recipes });
        const rid = (payload.new as { recipe_id?: string })?.recipe_id;
        if (rid) {
          void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.recipeDetail(rid) });
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recipe_tags' }, () => {
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.recipes });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recipe_media' }, (payload) => {
        const rid = (payload.new as { recipe_id?: string })?.recipe_id;
        if (rid) {
          void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.recipeDetail(rid) });
        }
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.recipes });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'groups' }, () => {
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.groups });
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.recipes });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, () => {
        void runVisibilityCheck();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_hidden_recipes' }, () => {
        void runVisibilityCheck();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId]);
}

export function useForegroundSync(userId: string | null): void {
  useEffect(() => {
    if (!userId || !isSupabaseConfigured()) return;

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void runVisibilityCheck();
      }
    });

    return () => sub.remove();
  }, [userId]);
}

let registeredPushUserId: string | null = null;

export async function registerPushToken(userId: string): Promise<void> {
  if (!isSupabaseConfigured() || !getNotificationsPref()) return;
  if (Platform.OS === 'web') return;
  if (registeredPushUserId === userId) return;
  registeredPushUserId = userId;

  try {
    const Notifications = await import('expo-notifications');
    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return;

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ||
      process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
      undefined;
    if (!projectId) return;

    const tokenRes = await Notifications.getExpoPushTokenAsync({ projectId });
    await supabase.from('push_tokens').upsert({
      user_id: userId,
      token: tokenRes.data,
      platform: Platform.OS,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Skip silently on emulators or before FCM credentials are configured.
  }
}

export async function unregisterPushToken(userId: string): Promise<void> {
  registeredPushUserId = null;
  if (!isSupabaseConfigured()) return;
  await supabase.from('push_tokens').delete().eq('user_id', userId);
}
