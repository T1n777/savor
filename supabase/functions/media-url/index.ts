import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { loadR2Config, presignGetObject } from '../_shared/r2.ts';
import { getEnv, requireUser } from '../_shared/supabase.ts';

const VIEW_URL_TTL_SEC = 60 * 60; // 1 hour

interface MediaUrlBody {
  mediaIds?: string[];
  recipeId?: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const { userClient } = await requireUser(req);
    const body = (await req.json()) as MediaUrlBody;

    if ((!body.mediaIds || body.mediaIds.length === 0) && !body.recipeId) {
      return errorResponse('Provide mediaIds or recipeId');
    }

    // Query through userClient so Postgres RLS (can_view_recipe_id) enforces access.
    let query = userClient
      .from('recipe_media')
      .select('id, object_key, thumb_key, status')
      .eq('status', 'ready');

    if (body.recipeId) {
      query = query.eq('recipe_id', body.recipeId);
    } else if (body.mediaIds) {
      query = query.in('id', body.mediaIds);
    }

    const { data: rows, error } = await query;
    if (error) {
      return errorResponse(error.message, 500);
    }

    const r2 = loadR2Config(getEnv);
    const expiresAt = new Date(Date.now() + VIEW_URL_TTL_SEC * 1000).toISOString();
    const urls: Record<string, { url: string; thumbUrl: string | null; expiresAt: string }> = {};

    await Promise.all(
      (rows ?? []).map(async (row) => {
        const [url, thumbUrl] = await Promise.all([
          presignGetObject(r2, row.object_key, VIEW_URL_TTL_SEC),
          row.thumb_key ? presignGetObject(r2, row.thumb_key, VIEW_URL_TTL_SEC) : Promise.resolve(null),
        ]);
        urls[row.id] = { url, thumbUrl, expiresAt };
      }),
    );

    return jsonResponse({ urls });
  } catch (err) {
    if (err instanceof Response) return err;
    return errorResponse(err instanceof Error ? err.message : 'Unexpected error', 500);
  }
});
