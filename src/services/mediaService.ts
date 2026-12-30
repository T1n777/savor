import { supabase } from '@/lib/supabase';
import type { SignedMediaUrl } from '@/types/domain';

const urlCache = new Map<string, SignedMediaUrl>();
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

function isFresh(entry: SignedMediaUrl | undefined): entry is SignedMediaUrl {
  if (!entry) return false;
  return new Date(entry.expiresAt).getTime() - Date.now() > REFRESH_MARGIN_MS;
}

export async function getSignedMediaUrls(
  mediaIds: string[],
): Promise<Record<string, SignedMediaUrl>> {
  const uniqueIds = Array.from(new Set(mediaIds.filter(Boolean)));
  const result: Record<string, SignedMediaUrl> = {};
  const missing: string[] = [];

  for (const id of uniqueIds) {
    const cached = urlCache.get(id);
    if (isFresh(cached)) {
      result[id] = cached;
    } else {
      missing.push(id);
    }
  }

  if (missing.length > 0) {
    const { data, error } = await supabase.functions.invoke<{
      urls: Record<string, SignedMediaUrl>;
    }>('media-url', {
      body: { mediaIds: missing },
    });
    if (!error && data?.urls) {
      for (const [id, entry] of Object.entries(data.urls)) {
        urlCache.set(id, entry);
        result[id] = entry;
      }
    }
  }

  return result;
}

export function clearMediaUrlCache(): void {
  urlCache.clear();
}

export async function deleteRecipeMedia(mediaId: string): Promise<void> {
  const { error } = await supabase.from('recipe_media').delete().eq('id', mediaId);
  if (error) throw new Error(error.message);
  urlCache.delete(mediaId);
}
