import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { createAdminClient, getEnv } from '../_shared/supabase.ts';

interface WebhookPayload {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  table: string;
  record?: {
    id?: string;
    is_private?: boolean;
    copied_from_id?: string | null;
  };
}

interface RecipientRow {
  user_id: string;
  token: string;
  author_name: string;
  recipe_title: string;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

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
      return errorResponse('Unauthorized webhook', 401);
    }

    const payload = (await req.json()) as WebhookPayload;

    // Notifications fire on NEW recipes only (never edits, private recipes, or saved copies).
    if (
      payload.type !== 'INSERT' ||
      payload.table !== 'recipes' ||
      !payload.record?.id ||
      payload.record.is_private ||
      payload.record.copied_from_id
    ) {
      return jsonResponse({ sent: 0, skipped: true });
    }

    const admin = createAdminClient();
    const { data, error } = await admin.rpc('recipe_notification_recipients', {
      p_recipe_id: payload.record.id,
    });
    if (error) {
      return errorResponse(error.message, 500);
    }

    const recipients = (data ?? []) as RecipientRow[];
    if (recipients.length === 0) {
      return jsonResponse({ sent: 0 });
    }

    const messages = recipients.map((r) => ({
      to: r.token,
      sound: 'default',
      title: 'New Family Recipe',
      body: `${r.author_name} added "${r.recipe_title}"`,
      data: {
        recipeId: payload.record?.id,
        url: `familyrecipes://recipe/${payload.record?.id}`,
      },
    }));

    // Expo Push API accepts up to 100 messages per request.
    let sent = 0;
    for (let i = 0; i < messages.length; i += 100) {
      const batch = messages.slice(i, i + 100);
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(batch),
      });
      if (res.ok) {
        sent += batch.length;
      }
    }

    return jsonResponse({ sent });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'Unexpected error', 500);
  }
});
