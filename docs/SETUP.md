# Family Recipes — Setup & Release Guide

This guide takes the repository from local code to an installable Android APK connected to Supabase, self-hosted **Garage** on `tinapple-server` (Tailscale Funnel), Google Sign-In, and Expo Push (FCM V1).

## 1. Prerequisites

- Node.js 20+ (this repo uses `npm`)
- Expo account (free) for EAS cloud APK builds & OTA updates
- Supabase account (free tier)
- `tinapple-server` running **Garage v2.6.0** + **Tailscale Funnel** on port `10000` *(already provisioned — see §3)*
- Google Cloud project (for Google OAuth)
- Firebase project (free, used **only** for Android push notifications via FCM V1)

## 2. Supabase Project Setup

1. Create a new Supabase project.
2. Link and push the schema + RPC migrations:
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```
3. Configure **Supabase Auth → Providers → Google**:
   - Enable Google provider.
   - Paste your **Web OAuth Client ID** and **Client Secret**.
4. Load the Garage S3 credentials from `tinapple-server` (or local gitignored `.env.garage.local`) and set Supabase Edge Function secrets:
   ```bash
   npx supabase secrets set --env-file .env.garage.local
   npx supabase secrets set WEBHOOK_SECRET=$(openssl rand -hex 24)
   ```
   *(If setting manually, retrieve values via `ssh tinarchy 'sudo cat /etc/garage-family-recipes.env'` — keys are `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET_NAME`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.)*
5. Deploy all 5 Edge Functions:
   ```bash
   npx supabase functions deploy media-upload-start
   npx supabase functions deploy media-upload-complete
   npx supabase functions deploy media-url
   npx supabase functions deploy notify-members
   npx supabase functions deploy media-gc
   ```
6. Create the **New Recipe Notification Webhook**:
   - In Supabase Dashboard → **Database → Webhooks → Create webhook**:
     - Table: `public.recipes`
     - Event: `INSERT`
     - Target: `https://YOUR_PROJECT_REF.supabase.co/functions/v1/notify-members`
     - HTTP Header: `x-webhook-secret: <same WEBHOOK_SECRET>`
7. Enable **Realtime** for `recipes`, `recipe_sections`, `recipe_tags`, `recipe_media`, `groups`, `group_members`, `group_hidden_recipes` under **Database → Publications → supabase_realtime**.
8. Schedule `media-gc` weekly (e.g. via Supabase `pg_cron` or a GitHub Action calling `POST /functions/v1/media-gc` with `x-webhook-secret`). It aborts incomplete multipart uploads older than 7 days and deletes unreferenced objects from Garage.

## 3. Self-Hosted Garage Media Storage (`tinapple-server`)

Garage is installed and active on `tinapple-server` (`ssh tinarchy`):

- **Binary & Service:** `/usr/local/bin/garage` (`v2.6.0` static musl binary), managed by `garage.service` (`User=garage`).
- **Config & Data:** `/etc/garage.toml` (SQLite metadata in `/var/lib/garage/meta`, object blocks in `/var/lib/garage/data`, 60 GB layout quota assigned on NVMe).
- **Internal Bindings:** `127.0.0.1:3900` (S3 API), `127.0.0.1:3901` (RPC), `127.0.0.1:3903` (Admin).
- **HTTPS Endpoint:** `https://tinapple-server.tail3dee69.ts.net:10000` via **Tailscale Funnel** (`tailscale funnel --bg --https=10000 http://127.0.0.1:3900`).
  - Devices on your Tailnet connect directly over WireGuard.
  - Supabase Cloud Edge Functions and family/friends' phones (without needing Tailscale installed) connect over Let's Encrypt TLS on `:10000`.
  - Bucket `family-recipes-media` is **100% private** (`Website access: false`): anonymous requests receive `403 AccessDenied`, and only 1-hour AWS SigV4 presigned URLs issued after Postgres RLS (`can_view_recipe_id`) succeed.
- **Useful Server Commands (`ssh tinarchy`):**
  ```bash
  sudo systemctl status garage.service
  sudo garage -c /etc/garage.toml status
  sudo garage -c /etc/garage.toml bucket info family-recipes-media
  sudo tailscale funnel status
  sudo cat /etc/garage-family-recipes.env
  ```

## 4. Google OAuth (for Sideloaded Android APK)

1. In Google Cloud Console → **APIs & Services → Credentials**:
   - Create a **Web application** OAuth Client ID (used as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`).
   - Create an **Android** OAuth Client ID for package `com.t1n777.familyrecipes`.
2. After running your first EAS Android build, grab its keystore SHA-1:
   ```bash
   npx eas-cli credentials --platform android
   ```
   Paste that SHA-1 into the Android OAuth client (and add your local debug keystore SHA-1 too if testing dev builds).

## 5. Push Notifications (Firebase FCM V1)

1. Create a free Firebase project and register Android app `com.t1n777.familyrecipes`.
2. Generate a Service Account JSON key under **Project Settings → Service accounts**.
3. Upload it to Expo EAS:
   ```bash
   npx eas-cli credentials --platform android
   ```
   Choose **Push Notifications (FCM V1)** and upload the service account JSON.

## 6. WhatsApp Invite Redirect Page (GitHub Pages)

1. In GitHub repo **Settings → Pages**, deploy `invite-page/` (or copy `invite-page/index.html` into a `gh-pages` branch).
2. Set `EXPO_PUBLIC_INVITE_BASE_URL` to your GitHub Pages URL (e.g. `https://t1n777.github.io/family-recipes`).
3. Invite links shared on WhatsApp look like `https://t1n777.github.io/family-recipes?code=AB3K7P`, which opens `familyrecipes://join/AB3K7P` directly in the app.

## 7. Build the Android APK & Push Updates

1. Copy `.env.example` to `.env` and fill in your `EXPO_PUBLIC_*` values.
2. Build an installable APK with EAS:
   ```bash
   npx eas-cli build --platform android --profile preview
   ```
3. Share the downloaded APK URL with family and friends.
4. For JS-only fixes and UI updates (no new APK required):
   ```bash
   npx eas-cli update --channel preview --message "Fix recipe timer layout"
   ```

## 8. Keep Supabase Free Tier Awake

Add these secrets in GitHub repo **Settings → Secrets and variables → Actions**:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- *(optional)* `SUPABASE_DB_URL` for automatic weekly `pg_dump` backup artifacts

`.github/workflows/supabase-keepalive.yml` pings Supabase every 5 days so the project never pauses after 7 idle days.

## 9. Phase 0 Real-Device Verification Checklist

Before handing the APK to Mom:
- [ ] Sign in with Google on an installed Android APK.
- [ ] Upload a long video (10+ min / 1 GB) over Wi-Fi to `tinapple-server`, kill the app mid-upload, reopen, and verify it resumes from the last completed 10 MB chunk without re-uploading completed parts.
- [ ] Measure 720p compression time on Mom's phone and confirm she prefers the default `720p Compressed` toggle (or switch her to `Original Quality` in Settings).
- [ ] Create a **Veg Friends** group (`diet_limit: veg`) and confirm Egg / Non-Veg recipes never appear or return media URLs for friends.
