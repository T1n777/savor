import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import {
  createMultipartUpload,
  loadR2Config,
  presignPutObject,
  presignUploadPart,
} from '../_shared/r2.ts';
import { createAdminClient, getEnv, requireUser } from '../_shared/supabase.ts';

const PART_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per part (supports multi-GB videos)
const URL_TTL_SEC = 60 * 60 * 6; // 6 hours for long uploads on slow connections

interface StartUploadBody {
  recipeId: string;
  mediaType: 'image' | 'video';
  contentType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  hasThumb?: boolean;
  position?: number;
}

function safeExt(contentType: string, mediaType: 'image' | 'video'): string {
  const lower = contentType.toLowerCase();
  if (lower.includes('mp4')) return 'mp4';
  if (lower.includes('quicktime') || lower.includes('mov')) return 'mov';
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  return mediaType === 'video' ? 'mp4' : 'jpg';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const { userClient, userId } = await requireUser(req);
    const body = (await req.json()) as StartUploadBody;

    if (!body.recipeId || !body.mediaType || !body.sizeBytes || body.sizeBytes <= 0) {
      return errorResponse('recipeId, mediaType, and positive sizeBytes are required');
    }

    const { data: canEdit, error: permErr } = await userClient.rpc('can_edit_recipe_id', {
      p_recipe_id: body.recipeId,
    });
    if (permErr || !canEdit) {
      return errorResponse('You do not have permission to add media to this recipe', 403);
    }

    const mediaId = crypto.randomUUID();
    const ext = safeExt(body.contentType || '', body.mediaType);
    const objectKey = `recipes/${body.recipeId}/${mediaId}/main.${ext}`;
    const thumbKey = body.hasThumb ? `recipes/${body.recipeId}/${mediaId}/thumb.jpg` : null;

    const admin = createAdminClient();
    const { error: insertErr } = await admin.from('recipe_media').insert({
      id: mediaId,
      recipe_id: body.recipeId,
      uploaded_by: userId,
      type: body.mediaType,
      object_key: objectKey,
      thumb_key: thumbKey,
      status: 'uploading',
      width: body.width ?? null,
      height: body.height ?? null,
      duration_sec: body.durationSec ?? null,
      size_bytes: Math.round(body.sizeBytes),
      position: body.position ?? 0,
    });
    if (insertErr) {
      return errorResponse(`Failed to record media item: ${insertErr.message}`, 500);
    }

    const r2 = loadR2Config(getEnv);
    const thumbUploadUrl = thumbKey
      ? await presignPutObject(r2, thumbKey, URL_TTL_SEC)
      : null;

    const useMultipart = body.sizeBytes > PART_SIZE_BYTES || body.mediaType === 'video';
    if (!useMultipart) {
      const uploadUrl = await presignPutObject(r2, objectKey, URL_TTL_SEC);
      return jsonResponse({
        mediaId,
        objectKey,
        thumbKey,
        mode: 'single',
        partSize: body.sizeBytes,
        uploadUrl,
        thumbUploadUrl,
      });
    }

    const partCount = Math.max(1, Math.ceil(body.sizeBytes / PART_SIZE_BYTES));
    const uploadId = await createMultipartUpload(
      r2,
      objectKey,
      body.contentType || (body.mediaType === 'video' ? 'video/mp4' : 'image/jpeg'),
    );

    const partUrls = await Promise.all(
      Array.from({ length: partCount }, async (_, idx) => {
        const partNumber = idx + 1;
        return {
          partNumber,
          url: await presignUploadPart(r2, objectKey, uploadId, partNumber, URL_TTL_SEC),
        };
      }),
    );

    return jsonResponse({
      mediaId,
      objectKey,
      thumbKey,
      mode: 'multipart',
      uploadId,
      partSize: PART_SIZE_BYTES,
      partUrls,
      thumbUploadUrl,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    return errorResponse(err instanceof Error ? err.message : 'Unexpected error', 500);
  }
});
