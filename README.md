# Savor

A private Android family recipe app with unlimited-length photo/video uploads, dynamic recipe sections, required Diet + custom tags, live group sync, and owner-controlled collaborative editing.

- **Live Website & Group Invite Portal:** [https://t1n777.github.io/savor/](https://t1n777.github.io/savor/)
- **Implementation plan:** [docs/PLAN.md](docs/PLAN.md)
- **Setup & APK release guide:** [docs/SETUP.md](docs/SETUP.md)

## Stack

- **App:** Expo (React Native) + TypeScript + `expo-router` + TanStack Query (MMKV offline cache)
- **Database / Auth / Realtime:** Supabase (PostgreSQL + RLS + Edge Functions + Google Sign-In)
- **Media:** Self-hosted **Garage** S3 object storage (`savor-media`) on `tinapple-server` (exposed over HTTPS via Tailscale Funnel on `:10000`), with 10 MB resumable multipart uploads & streaming signed URLs
- **Notifications:** Expo Push (FCM V1) for new recipes only

## Local Verification

```bash
npm install
npm run typecheck        # TypeScript strict check
npm test                 # Vitest (includes real Postgres RLS suite via PGlite)
npm run check:functions  # Deno typecheck for all 5 Supabase Edge Functions
```

## Project Layout

- `app/` — `expo-router` screens (Auth, Recipes, Groups, Tags, Settings, Editor, History, Join)
- `src/` — types, storage, services, chunked upload queue, UI components, and tests
- `supabase/migrations/` — Postgres schema, triggers, RLS policies, and transactional RPCs
- `supabase/functions/` — Garage S3 multipart upload, signed streaming URL, notification, and GC Edge Functions
- `supabase/tests/` — pgTAP test suite (run in GitHub Actions CI)
- `site/` — Material 3 Expressive static showcase & group invite deep-link site (deployed via GitHub Pages)
- `invite-page/` — standalone static redirect page for WhatsApp invite links
