# Family Recipe App: Implementation Plan (v2)

> **Decisions so far:** Android only, installed as an APK (no Play Store). English only. Push notifications for **new recipes only**. Members can add their own recipes. Members can save private copies. A required **Diet** field. **No limit on video length.** Recipe authors can choose to let others edit.

## 1. Summary

A family recipe app (Android APK) where:
- recipes have **unlimited photos and videos of any length**
- recipes have flexible **sections**: *Ingredients* and *Process* by default, plus any number of custom ones
- each recipe has **one required Diet** (Veg / Egg / Non-Veg) and any number of **custom tags** (defaults: Curry, Chutney, Palya, Gravy, Dry, Sweet), used for filtering
- **Groups are shared cookbooks**: the owner sets the group's diet limit and who can add recipes. Each member decides what they share into it. Everyone sees new recipes immediately.
- **Edits are owner-controlled**: by default only the author can edit. An author can allow a group's members to edit their recipes, with full history and undo.

---

## 2. Tech Stack

| Layer | Choice | Why |
|---|---|---|
| App | **Expo (React Native) + TypeScript**, expo-router | Fast to build. EAS builds the APK. **EAS Update** pushes fixes to installed phones without a new APK. |
| Database / auth / realtime | **Supabase** (Postgres, Auth, Realtime, Edge Functions) | The sharing rules are relational, and Postgres **Row Level Security (RLS)** enforces them inside the database. |
| Login | Google Sign-In (native) → `supabase.auth.signInWithIdToken` | Works from a sideloaded APK once the APK's signing-key fingerprint (SHA-1) is registered with Google. |
| **Media storage** | **Self-hosted Garage** on `tinapple-server` (private S3 bucket exposed over Let's Encrypt HTTPS via Tailscale Funnel on `:10000`). Edge Functions check permissions and hand out short-lived upload/download links. | $0 storage and **$0 egress**, lightweight Rust binary (~40 MB RAM), supports S3 multipart uploads and HTTP `Range` streaming, reachable by both Supabase Cloud and family/friends' phones without needing Tailscale installed on every phone. Supabase Storage's free plan caps files at **50 MB**, which rules out long videos. |
| Sync | Supabase Realtime (as a "something changed" signal) + **TanStack Query** cache | The data itself always comes from queries filtered by RLS. |
| Offline reading | TanStack Query saved to MMKV + `expo-image` disk cache | Works in the kitchen with no internet. |
| Push | Expo Push, using Firebase Cloud Messaging (FCM) V1 credentials | Android push requires a (free) Firebase project, used **only** for notifications. |
| Forms | react-hook-form + zod | Handles the dynamic sections editor. |
| Tests | pgTAP (database/RLS), Jest + React Native Testing Library, Maestro (end-to-end) | |

**Why not Firebase as the database?** Its security rules can't do joins. Tag-, diet- and member-based sharing would mean keeping copies of every recipe for every group and rewriting them whenever a rule changes. That is fragile and can leak recipes. Postgres works out access when data is read, so a rule change takes effect immediately.

---

## 3. Sharing and Permissions Model

### 3.1 Recipe-level fields
| Field | Rule |
|---|---|
| `diet` | **Required**, exactly one of `veg`, `egg`, `non_veg`. Can't save without it. Can't be deleted or renamed. |
| Tags | Free-form, owned by each user. Used for organising, filtering, and tag-based share rules. |
| `is_private` | "Never share". Overrides every rule. |
| `copied_from_id` | Set on "Save a copy". **Copies are always private** (enforced by a DB constraint). They show "Originally by …". |
| `edit_locked` | Author-only switch: "nobody else can edit this one", even in groups where editing is allowed. |

### 3.2 Group settings (group owner only)
- Name
- **Diet limit**: `any` / `veg` / `veg_egg`. Enforced for **every** contributor.
- **Who can add recipes**: `owner_only` / `everyone`
- Members: invite, remove
- **Hide a recipe from this group** (moderation), even if the author's rule includes it

### 3.3 Each member's settings per group (each person controls their own recipes)
Chosen when joining and changeable at any time:

| Share mode | Meaning |
|---|---|
| `all` | All my recipes |
| `tags` | Only my recipes with any of these tags |
| `manual` | Only recipes I pick (**the default for new members**) |
| `none` | Just reading |

Hand-picked recipes are added on top of any mode except `none`. The group owner's own mode defaults to `all`.

**Edit permission**: `allow_edit` (default **off**). "Let members of this group edit my recipes that are shared here." For example, Mom turns it on for Family and leaves it off for Veg Friends.

### 3.4 Who can see a recipe
You can see recipe **R** by author **A** if **you are A**, or all of these are true:
- R is not private (so it is not a copy)
- you and A are both in some group G
- G allows A to add recipes (A is the group owner, or G allows everyone)
- R's diet passes G's diet limit
- G hasn't hidden R
- A's share mode in G includes R

### 3.5 Who can edit a recipe
- **The author** can edit everything, including diet, tags, privacy, locking and deletion.
- **Other editors** (R is visible to them through a group where A has `allow_edit` on, and R isn't `edit_locked`) can change the title, description, metadata, sections and media. They **cannot** change diet, tags, privacy or locking, and cannot delete the recipe. Those fields control who can see the recipe, so letting editors change them could leak it.
- Every save creates a **revision** (who, when, a full snapshot). The author can view history and **restore** any version.
- **Conflict-safe saves**: each recipe carries a `version` number. If two people edit at once, the second save is rejected with "Someone else changed this recipe, review their changes" instead of silently overwriting.
- The recipe view shows "Last edited by Aunt X".

```mermaid
flowchart TD
    A["Viewer opens recipe"] --> B{"Is viewer the author?"}
    B -- yes --> FULL["Full edit"]
    B -- no --> C{"Visible via a shared group?"}
    C -- no --> HIDDEN["Not visible"]
    C -- yes --> D{"Author allows edit in that group and recipe not locked?"}
    D -- yes --> PART["Edit content only (no diet, tags, privacy, delete)"]
    D -- no --> RO["Read-only + Save a copy"]
```

### 3.6 Behaviour summary
| Event | Result |
|---|---|
| A recipe is created that matches a group | Members see it within seconds and get a push notification |
| A recipe is edited (by the author or an editor) | Updates appear live. No push notification. |
| The author deletes a recipe | Gone for everyone. Saved copies stay. |
| The author changes tags, diet or share mode | Visibility changes immediately, with nothing copied |
| A member leaves or is removed | Their access ends immediately. Their own saved copies stay. Their recipes leave the group. |
| A person is in several groups with you | Each recipe appears once, labelled with the groups it came through |

---

## 4. Data Model (Postgres)

```mermaid
erDiagram
    profiles ||--o{ recipes : authors
    profiles ||--o{ tags : owns
    profiles ||--o{ groups : owns
    groups ||--o{ group_members : has
    group_members ||--o{ member_share_tags : "tag rule"
    groups ||--o{ group_recipe_picks : "manual picks"
    groups ||--o{ group_hidden_recipes : moderation
    groups ||--o{ group_invites : has
    recipes ||--o{ recipe_sections : has
    recipes ||--o{ recipe_media : has
    recipes ||--o{ recipe_tags : has
    recipes ||--o{ recipe_revisions : history
    tags ||--o{ recipe_tags : ""
    profiles ||--o{ push_tokens : has
```

```sql
create type diet as enum ('veg','egg','non_veg');
create type share_mode as enum ('all','tags','manual','none');
create type diet_limit as enum ('any','veg','veg_egg');

profiles (id uuid pk → auth.users, display_name, avatar_url, created_at)

recipes (
  id uuid pk, owner_id uuid not null → profiles,
  title text not null, description text,
  diet diet not null,
  servings int, prep_minutes int, cook_minutes int,
  is_private bool not null default false,
  edit_locked bool not null default false,
  copied_from_id uuid null,               -- no FK: the original may be deleted
  copied_from_author text null,           -- "Originally by Mom"
  cover_media_id uuid null,
  version int not null default 1,
  last_edited_by uuid → profiles,
  search tsvector,                        -- maintained by trigger (title, description, section text)
  created_at, updated_at,
  check (copied_from_id is null or is_private)   -- copies can never be shared
)

recipe_sections (
  id uuid pk, recipe_id → recipes on delete cascade,
  kind text check (kind in ('ingredients','steps','text')),
  title text not null, position int not null,
  items jsonb not null default '[]'
  -- ingredients: [{qty, unit, name, note}]
  -- steps:       [{text, media_ids[], timer_sec}]
  -- text:        [{text}]
)

recipe_media (
  id uuid pk, recipe_id → recipes on delete cascade,
  uploaded_by uuid → profiles,
  type text check (type in ('image','video')),
  object_key text,  thumb_key text,       -- Garage S3 keys: recipes/{recipe_id}/{media_id}/...
  status text check (status in ('uploading','ready','failed')),
  width int, height int, duration_sec numeric, size_bytes bigint,
  position int, created_at
)

recipe_revisions (id, recipe_id → recipes on delete cascade, version int,
                  edited_by uuid, snapshot jsonb, created_at)

tags (id, owner_id, name, color, is_default bool, unique(owner_id, lower(name)))
recipe_tags (recipe_id, tag_id, pk(recipe_id, tag_id))

groups (id, owner_id, name,
        diet_limit diet_limit default 'any',
        contributions text check (contributions in ('owner_only','everyone')) default 'everyone',
        created_at)

group_members (group_id, user_id, role text check (role in ('owner','member')),
               share_mode share_mode not null default 'manual',
               allow_edit bool not null default false,
               joined_at, pk(group_id, user_id))

member_share_tags   (group_id, user_id, tag_id, pk(group_id, user_id, tag_id))  -- tag must belong to user_id
group_recipe_picks  (group_id, recipe_id, pk(group_id, recipe_id))              -- added by the recipe's author
group_hidden_recipes(group_id, recipe_id, hidden_by, pk(group_id, recipe_id))   -- group owner only
group_invites (id, group_id, code text unique, created_by, expires_at, max_uses, uses)
push_tokens (user_id, token, pk(user_id, token))
```

### Access functions

```sql
-- every group through which the current user can see recipe r, with whether editing is allowed
create function recipe_access(r recipes)
returns table (group_id uuid, can_edit bool)
language sql stable security definer as $$
  select g.id, au.allow_edit and not r.edit_locked
  from groups g
  join group_members me on me.group_id = g.id and me.user_id = auth.uid()
  join group_members au on au.group_id = g.id and au.user_id = r.owner_id
  where not r.is_private
    and (g.contributions = 'everyone' or r.owner_id = g.owner_id)
    and (g.diet_limit = 'any'
         or (g.diet_limit = 'veg'     and r.diet = 'veg')
         or (g.diet_limit = 'veg_egg' and r.diet in ('veg','egg')))
    and not exists (select 1 from group_hidden_recipes h
                    where h.group_id = g.id and h.recipe_id = r.id)
    and au.share_mode <> 'none'
    and (au.share_mode = 'all'
         or exists (select 1 from group_recipe_picks p
                    where p.group_id = g.id and p.recipe_id = r.id)
         or (au.share_mode = 'tags' and exists (
               select 1 from recipe_tags rt
               join member_share_tags mst on mst.tag_id = rt.tag_id
               where mst.group_id = g.id and mst.user_id = r.owner_id
                 and rt.recipe_id = r.id)));
$$;

create function can_view_recipe(r recipes) returns bool ... -- owner or exists(recipe_access(r))
create function can_edit_recipe(r recipes) returns bool ... -- owner or exists(recipe_access(r) where can_edit)
```

### RLS summary
| Table | SELECT | Write |
|---|---|---|
| recipes | `can_view_recipe` | INSERT/DELETE: owner only. UPDATE: owner, or editors through `save_recipe` (which rejects changes to restricted fields) |
| recipe_sections / recipe_media | parent `can_view_recipe` | parent `can_edit_recipe` |
| recipe_tags | parent visible | recipe owner only |
| recipe_revisions | recipe owner and editors | inserted only by `save_recipe` |
| tags | own, or attached to visible recipes | own |
| groups | owner or members | owner |
| group_members | members of the same group | owner removes anyone. A member updates their **own** row's `share_mode` and `allow_edit`, or deletes it (leave). Joining only through `redeem_invite`. |
| member_share_tags / group_recipe_picks | group members | the user/author themselves, and only with their own tags/recipes |
| group_hidden_recipes | group members | group owner |

### Server functions (RPC, each runs as a single transaction)
- `handle_new_user()` trigger: creates the profile and seeds the default tags
- `create_group(...)`: creates the group and adds the owner as a member with `share_mode = 'all'`
- `create_invite(group_id)` / `redeem_invite(code, share_mode, tag_ids[])`: the joining screen asks what to share, with **All my recipes** offered alongside the other options
- `save_recipe(payload, expected_version)`: checks permissions, rejects restricted-field changes from non-owners, checks the version, writes the recipe, sections and tags, writes a revision, then bumps `version`, `updated_at` and `last_edited_by`
- `restore_revision(revision_id)`: owner only
- `copy_recipe(recipe_id)`: creates a private copy, including copying the media files
- `delete_account()`: deletes all of the user's rows and queues deletion of their unreferenced Garage media

---

## 5. Media: Unlimited-Length Videos

```mermaid
sequenceDiagram
    participant App
    participant EF as Edge Function
    participant S3 as Garage (tinapple-server)
    participant DB as Postgres

    App->>App: compress (720p) + generate thumbnail
    App->>EF: media-upload-start(recipe_id, size, type)
    EF->>DB: can_edit_recipe? insert recipe_media(status=uploading)
    EF-->>App: multipart upload id + presigned part URLs
    loop each 10 MB part (resumable)
        App->>S3: PUT part
    end
    App->>EF: media-upload-complete(parts)
    EF->>S3: complete multipart
    EF->>DB: status=ready
```

- **No duration limit.** Videos are compressed on the phone to **720p H.264 at about 2 Mbps (≈15 MB per minute)**, with an optional "keep original quality" setting. A 30-minute video is about 450 MB.
- **Resumable chunked uploads.** The upload queue is saved on the phone. If the app is killed or the network drops, it resumes from the last finished chunk when the app reopens. The recipe saves immediately and media shows "uploading…" until done.
- **Android realities.** Compressing a long video takes minutes. The upload screen shows progress and keeps the screen awake. Fully background uploads (through an Android foreground service) are a later improvement.
- **Viewing.** The `media-url` Edge Function checks `can_view_recipe` and returns a download link valid for 1 hour. Garage supports seeking (HTTP range requests), so long videos stream and can be scrubbed without downloading the whole file. Thumbnails are cached on disk.
- **Housekeeping.** The weekly `media-gc` Edge Function aborts unfinished multipart uploads older than 7 days and deletes unreferenced objects queued in `media_delete_queue`. The Settings screen shows upload queue status.
- **Cost:** **$0/month** (self-hosted on `tinapple-server` with 60 GB assigned on NVMe, expandable anytime).

> [!NOTE]
> **Spike in Phase 0:** reading a large file in chunks for multipart upload on React Native. Candidates are the expo-file-system `File`/`FileHandle` API and `react-native-blob-util`. Prove a 1 GB upload works on a real device before building on it.

---

## 6. Sync, Notifications, Invites

- **Live:** subscribe to Realtime changes on `recipes` and child tables, and use each event only to trigger a refetch.
- **Catch-up:** when the app opens or comes back to the foreground, fetch recipes changed since `last_synced_at`, then check which cached IDs are still visible and remove the rest (deleted, unshared, or you were removed). This is the safety net, because Realtime doesn't reliably report lost access.
- **Push (new recipes only):** a database webhook on recipe INSERT calls the `notify-members` Edge Function, which finds every user who can now see the recipe and sends an Expo push. Private recipes and copies never trigger notifications.
- **Invites:** WhatsApp only makes `https://` links clickable, so each invite has:
  - a **6-character code** to type in, and
  - an `https://` link to a tiny redirect page on GitHub Pages that opens `familyrecipes://join/CODE` in the app.

  Codes expire after 7 days and have a use limit.

---

## 7. Screens (details deferred)

| Screen | Contents |
|---|---|
| Sign in | Google button |
| Library | My recipes / Shared with me (filter by group or person). Diet chips, tag chips (match any or all), search. |
| Recipe view | Media carousel, diet badge, sections, ingredient checklist, step timers, keep-screen-on cooking mode. "Last edited by". Edit (if allowed), Save a copy, History (author). |
| Editor | Title, **diet (required)**, media queue, default Ingredients and Process sections, + Add section (list, steps or text), reorder, tags, private switch, lock-editing switch, "Share into groups" picks |
| Groups list / detail | Members. My share mode for this group, plus tag picker, plus "allow members to edit my recipes". Owner-only: diet limit, who can add, invite, remove member, hidden recipes. Live preview: "You're sharing N recipes here". |
| Join | Code entry or link → group preview → "What do you want to share?" (All / Tags / Pick manually / Nothing) |
| Tags | Add, rename, recolor, delete |
| Settings | Notifications, storage used, video quality, sign out, delete account |

---

## 8. Repository Layout

```
family-recipes/
├─ app/                       # expo-router screens
├─ src/{lib,services,hooks,components,types}/
├─ supabase/
│  ├─ migrations/             # schema, RLS, functions, triggers
│  ├─ functions/              # media-upload-start, media-upload-complete, media-url,
│  │                          # notify-members, media-gc
│  ├─ tests/                  # pgTAP
│  └─ seed.sql
├─ invite-page/               # GitHub Pages redirect page
├─ e2e/                       # Maestro flows
└─ docs/PLAN.md
```

---

## 9. Roadmap

```mermaid
flowchart LR
    P0["Phase 0: Setup and spikes"] --> P1["Phase 1: Solo recipes and media"]
    P1 --> P2["Phase 2: Groups and sync"]
    P2 --> P3["Phase 3: Collaborative editing"]
    P3 --> P4["Phase 4: Polish and APK release"]
```

### Phase 0: Setup and spikes (about 3–4 days)
- [ ] Expo + TypeScript + expo-router, lint, EAS project. `preview` build profile → **APK**.
- [ ] Supabase project and local stack, migrations in git, GitHub Actions CI (lint, typecheck, `supabase test db`)
- [ ] Google OAuth: Web client + Android client (SHA-1 of the debug **and** EAS keystores) → native sign-in
- [x] Self-hosted Garage S3 bucket on `tinapple-server` + Tailscale Funnel `:10000` + API key
- [ ] **Spike:** 1 GB chunked resumable upload to `tinapple-server` from a real Android device
- [ ] **Spike:** on-device 720p video compression speed for a 10-minute clip
- **Done when:** you can sign in on an APK and the 1 GB upload works.

### Phase 1: Solo recipes and media (about 2 weeks)
- [ ] Recipes, sections, tags, diet, media and revisions tables. Owner-only RLS.
- [ ] Default tag seeding. Diet is required in the database and the UI.
- [ ] `save_recipe` RPC with versioning and a revision snapshot
- [ ] Dynamic sections editor
- [ ] Media pipeline: pick multiple → compress → resumable queue → Garage S3 → thumbnails → carousel and video player
- [ ] Filters (diet, tags), full-text search, offline read cache
- **Done when:** Mom can create, edit and filter recipes with long videos on her phone.

### Phase 2: Groups and live sync (about 2 weeks)
- [ ] Group tables, `recipe_access` / `can_view_recipe`, full RLS, media-URL authorisation
- [ ] **pgTAP visibility tests (§10) pass before any UI work starts**
- [ ] Create group, invite (code + redirect page), join flow with share-mode choice
- [ ] Per-member share settings, manual picks, owner moderation (hide recipe, remove member)
- [ ] Shared-with-me library, Realtime → refetch, foreground catch-up and visibility check
- [ ] FCM project + Expo push, `notify-members` for new recipes
- [ ] Save a copy (private, media copied)
- **Done when:** Mom adds a recipe and family members get it within seconds. The veg group never sees Egg or Non-Veg recipes.

### Phase 3: Collaborative editing (about 1 week)
- [ ] `allow_edit` per member per group, `edit_locked` per recipe, `can_edit_recipe`
- [ ] Editor restrictions for non-owners, enforced in `save_recipe` and the RLS policies
- [ ] Version-conflict handling UI
- [ ] Revision history list, compare view, restore (owner)
- **Done when:** Dad can fix a typo in Mom's Family recipe, Mom sees "edited by Dad" and can undo it, and the Veg Friends group can't edit.

### Phase 4: Polish and release (about 4–5 days)
- [ ] Cooking mode, empty states, icon and splash screen
- [ ] Sentry error reporting, weekly `media-gc` cleanup (stale multipart + deleted objects)
- [ ] Supabase keep-alive (the free tier pauses after 7 idle days) via a scheduled GitHub Action, plus a weekly `pg_dump` backup to a private location
- [ ] Signed release APK through EAS, shared by link. EAS Update channel for over-the-air fixes. In-app "new APK available" prompt for changes that need a fresh install.

**Estimate: about 6–8 weeks of part-time work.**

---

## 10. Critical Tests (pgTAP)

1. A Family group member (`any`, Mom `all`) sees all of Mom's non-private recipes.
2. A Veg group member never sees Egg or Non-Veg recipes, **even if Mom's mode is `all`** and even through manual picks. This applies to the recipe, its sections, media rows and media URLs.
3. Changing a recipe's diet from Non-Veg to Veg makes it appear in the Veg group, and changing it back removes it.
4. `tags` mode: a recipe appears only when it has one of the chosen tags. Removing the tag hides it.
5. `manual` mode: only picked recipes appear. `none` shares nothing, even picked ones.
6. Private recipes and copies are never visible to anyone else. Trying to un-private a copy fails.
7. With "owner only" contributions, other members' recipes are not visible through that group.
8. A recipe hidden by the group owner disappears for that group only.
9. A member cannot edit a recipe unless the author has `allow_edit` on in a shared group and the recipe is unlocked. Editors cannot change diet, tags, privacy or locking, or delete the recipe.
10. A stale `expected_version` is rejected, and each successful save writes exactly one revision.
11. A removed or departed member loses access immediately. Only valid, unexpired invites let someone join.
12. Users can't put other people's tags or recipes into their share rules or picks.
13. A CI check fails if any table has RLS turned off.

---

## 11. Costs (expected)

| Item | Cost |
|---|---|
| Supabase | Free (keep-alive needed). Pro at $25/month only if the database grows past 500 MB, which is unlikely. |
| Media storage (Garage on `tinapple-server`) | $0 (self-hosted, 60 GB assigned on NVMe, $0 egress) |
| Firebase (push only) | Free |
| Expo EAS | Free tier (limited monthly builds; local builds are also possible) |
| Distribution | $0 (APK) |

---

## 12. Remaining Open Items
- Keep **Egg** as the third diet option? (assumed yes)
- Confirm the repo name and visibility (created as **private** `family-recipes`)
