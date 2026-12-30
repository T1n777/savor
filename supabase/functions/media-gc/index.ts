import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import {
  abortStaleMultipartUploads,
  deleteObject,
  loadS3Config,
} from '../_shared/s3.ts';
import { createAdminClient, getEnv } from '../_shared/supabase.ts';

const STALE_UPLOAD_DAYS = 7;
const BATCH_SIZE = 100;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const expectedSecret = getEnv('WEBHOOK_SECRET');
    const suppliedSecret = req.headers.get('x-webhook-secret');
    if (!suppliedSecret || suppliedSecret !== expectedSecret) {
      return errorResponse('Unauthorized', 401);
    }

    const admin = createAdminClient();
    const s3 = loadS3Config(getEnv);

    // 1. Abort unfinished S3 multipart uploads in Garage older than 7 days.
    const multipartAborted = await abortStaleMultipartUploads(s3, STALE_UPLOAD_DAYS);

    // 2. Delete recipe_media rows stuck in 'uploading' for > 7 days.
    //    The AFTER DELETE trigger queues unreferenced keys into media_delete_queue.
    const cutoffIso = new Date(
      Date.now() - STALE_UPLOAD_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();

    const { data: staleRows } = await admin
      .from('recipe_media')
      .delete()
      .eq('status', 'uploading')
      .lt('created_at', cutoffIso)
      .select('id');

    // 3. Drain media_delete_queue in batches.
    const { data: queued, error: queueErr } = await admin
      .from('media_delete_queue')
      .select('id, object_key')
      .order('created_at', { ascending: true })
      .limit(BATCH_SIZE);

    if (queueErr) {
      return errorResponse(queueErr.message, 500);
    }

    const deletedIds: string[] = [];
    const failedKeys: string[] = [];

    for (const item of queued ?? []) {
      try {
        await deleteObject(s3, item.object_key);
        deletedIds.push(item.id);
      } catch {
        failedKeys.push(item.object_key);
      }
    }

    if (deletedIds.length > 0) {
      await admin.from('media_delete_queue').delete().in('id', deletedIds);
    }

    return jsonResponse({
      multipartAborted,
      staleRowsRemoved: staleRows?.length ?? 0,
      objectsDeleted: deletedIds.length,
      objectsFailed: failedKeys.length,
    });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'Unexpected error', 500);
  }
});
