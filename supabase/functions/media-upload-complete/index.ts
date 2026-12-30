import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import {
  abortMultipartUpload,
  completeMultipartUpload,
  loadR2Config,
  type CompletedPart,
} from '../_shared/r2.ts';
import { createAdminClient, getEnv, requireUser } from '../_shared/supabase.ts';

interface CompleteUploadBody {
  mediaId: string;
  action?: 'complete' | 'abort';
  uploadId?: string | null;
  parts?: CompletedPart[];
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
    const body = (await req.json()) as CompleteUploadBody;

    if (!body.mediaId) {
      return errorResponse('mediaId is required');
    }

    const admin = createAdminClient();
    const { data: media, error: fetchErr } = await admin
      .from('recipe_media')
      .select('id, recipe_id, object_key, status')
      .eq('id', body.mediaId)
      .single();

    if (fetchErr || !media) {
      return errorResponse('Media record not found', 404);
    }

    const { data: canEdit } = await userClient.rpc('can_edit_recipe_id', {
      p_recipe_id: media.recipe_id,
    });
    if (!canEdit) {
      return errorResponse('You do not have permission to finalize this media', 403);
    }

    const r2 = loadR2Config(getEnv);

    if (body.action === 'abort') {
      if (body.uploadId) {
        await abortMultipartUpload(r2, media.object_key, body.uploadId);
      }
      await admin
        .from('recipe_media')
        .update({ status: 'failed' })
        .eq('id', media.id);
      return jsonResponse({ mediaId: media.id, status: 'failed' });
    }

    if (body.uploadId) {
      if (!body.parts || body.parts.length === 0) {
        return errorResponse('parts array is required for multipart completion');
      }
      await completeMultipartUpload(r2, media.object_key, body.uploadId, body.parts);
    }

    const { error: updateErr } = await admin
      .from('recipe_media')
      .update({ status: 'ready' })
      .eq('id', media.id);
    if (updateErr) {
      return errorResponse(`Failed to mark media ready: ${updateErr.message}`, 500);
    }

    // Promote first ready media as cover if the recipe doesn't have one yet.
    const { data: recipe } = await admin
      .from('recipes')
      .select('cover_media_id')
      .eq('id', media.recipe_id)
      .single();

    if (recipe && !recipe.cover_media_id) {
      await admin
        .from('recipes')
        .update({ cover_media_id: media.id })
        .eq('id', media.recipe_id);
    }

    return jsonResponse({ mediaId: media.id, status: 'ready' });
  } catch (err) {
    if (err instanceof Response) return err;
    return errorResponse(err instanceof Error ? err.message : 'Unexpected error', 500);
  }
});
