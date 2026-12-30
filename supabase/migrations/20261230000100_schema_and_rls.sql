-- Family Recipes: core schema, triggers, SECURITY DEFINER access helpers, and RLS policies.
-- Safe to run on both Supabase PostgreSQL 15+ and PGlite (no pgcrypto/external extensions required).

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
create type public.diet as enum ('veg', 'egg', 'non_veg');
create type public.share_mode as enum ('all', 'tags', 'manual', 'none');
create type public.diet_limit as enum ('any', 'veg', 'veg_egg');

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0),
  color text not null default '#C85A32',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

create unique index tags_owner_lower_name_idx
  on public.tags (owner_id, lower(name));

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) > 0),
  description text not null default '',
  diet public.diet not null,
  servings integer check (servings is null or servings > 0),
  prep_minutes integer check (prep_minutes is null or prep_minutes >= 0),
  cook_minutes integer check (cook_minutes is null or cook_minutes >= 0),
  is_private boolean not null default false,
  edit_locked boolean not null default false,
  copied_from_id uuid null,
  copied_from_author text null,
  cover_media_id uuid null,
  version integer not null default 1 check (version >= 1),
  last_edited_by uuid null references public.profiles (id) on delete set null,
  search tsvector not null default ''::tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  constraint copies_must_be_private check (copied_from_id is null or is_private = true)
);

create index recipes_owner_id_idx on public.recipes (owner_id);
create index recipes_updated_at_idx on public.recipes (updated_at desc);
create index recipes_search_gin_idx on public.recipes using gin (search);

create table public.recipe_sections (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  kind text not null check (kind in ('ingredients', 'steps', 'text')),
  title text not null check (char_length(btrim(title)) > 0),
  position integer not null default 0,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index recipe_sections_recipe_pos_idx
  on public.recipe_sections (recipe_id, position);

create table public.recipe_media (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  uploaded_by uuid null references public.profiles (id) on delete set null,
  type text not null check (type in ('image', 'video')),
  object_key text not null,
  thumb_key text null,
  status text not null default 'uploading' check (status in ('uploading', 'ready', 'failed')),
  width integer,
  height integer,
  duration_sec numeric,
  size_bytes bigint,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index recipe_media_recipe_pos_idx
  on public.recipe_media (recipe_id, position);

create table public.recipe_revisions (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  version integer not null,
  edited_by uuid null references public.profiles (id) on delete set null,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique (recipe_id, version)
);

create index recipe_revisions_recipe_ver_idx
  on public.recipe_revisions (recipe_id, version desc);

create table public.recipe_tags (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (recipe_id, tag_id)
);

create index recipe_tags_tag_id_idx on public.recipe_tags (tag_id);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) > 0),
  diet_limit public.diet_limit not null default 'any',
  contributions text not null default 'everyone' check (contributions in ('owner_only', 'everyone')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index groups_owner_id_idx on public.groups (owner_id);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  share_mode public.share_mode not null default 'manual',
  allow_edit boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index group_members_user_id_idx on public.group_members (user_id);

create table public.member_share_tags (
  group_id uuid not null,
  user_id uuid not null,
  tag_id uuid not null,
  primary key (group_id, user_id, tag_id),
  foreign key (group_id, user_id) references public.group_members (group_id, user_id) on delete cascade,
  foreign key (tag_id, user_id) references public.tags (id, owner_id) on delete cascade
);

create table public.group_recipe_picks (
  group_id uuid not null references public.groups (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  picked_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, recipe_id),
  foreign key (recipe_id, picked_by) references public.recipes (id, owner_id) on delete cascade,
  foreign key (group_id, picked_by) references public.group_members (group_id, user_id) on delete cascade
);

create table public.group_hidden_recipes (
  group_id uuid not null references public.groups (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  hidden_by uuid null references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (group_id, recipe_id)
);

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  code text not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  max_uses integer null check (max_uses is null or max_uses > 0),
  uses integer not null default 0 check (uses >= 0),
  created_at timestamptz not null default now()
);

create table public.push_tokens (
  user_id uuid not null references public.profiles (id) on delete cascade,
  token text not null check (char_length(btrim(token)) > 0),
  platform text not null default 'android',
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);

create table public.media_delete_queue (
  id uuid primary key default gen_random_uuid(),
  object_key text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. Search & Integrity Trigger Functions
-- ---------------------------------------------------------------------------
create or replace function public.compute_recipe_search(
  p_recipe_id uuid,
  p_title text,
  p_description text
)
returns tsvector
language sql
stable
security definer
set search_path = public
as $$
  select
    setweight(to_tsvector('english', coalesce(p_title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(p_description, '')), 'B') ||
    setweight(
      to_tsvector(
        'english',
        coalesce((
          select string_agg(
            concat_ws(
              ' ',
              s.title,
              (
                select string_agg(
                  concat_ws(' ', elem->>'name', elem->>'note', elem->>'text'),
                  ' '
                )
                from jsonb_array_elements(s.items) as elem
                where jsonb_typeof(elem) = 'object'
              )
            ),
            ' '
          )
          from public.recipe_sections s
          where s.recipe_id = p_recipe_id
        ), '')
      ),
      'C'
    );
$$;

revoke all on function public.compute_recipe_search(uuid, text, text) from public;
grant execute on function public.compute_recipe_search(uuid, text, text) to authenticated, service_role;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_display_name text;
  v_avatar_url text;
begin
  v_display_name := coalesce(
    nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data->>'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Family Member'
  );
  v_avatar_url := nullif(btrim(new.raw_user_meta_data->>'avatar_url'), '');

  insert into public.profiles (id, display_name, avatar_url)
  values (new.id, v_display_name, v_avatar_url)
  on conflict (id) do nothing;

  insert into public.tags (owner_id, name, color, is_default)
  values
    (new.id, 'Curry',   '#C85A32', true),
    (new.id, 'Chutney', '#4D7C0F', true),
    (new.id, 'Palya',   '#15803D', true),
    (new.id, 'Gravy',   '#B45309', true),
    (new.id, 'Dry',     '#9A3412', true),
    (new.id, 'Sweet',   '#BE185D', true)
  on conflict do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.refresh_recipe_search_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.search := public.compute_recipe_search(new.id, new.title, new.description);
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger recipes_refresh_search
  before insert or update of title, description on public.recipes
  for each row execute function public.refresh_recipe_search_trigger();

create or replace function public.refresh_recipe_from_section()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recipe_id uuid;
begin
  v_recipe_id := case when tg_op = 'DELETE' then old.recipe_id else new.recipe_id end;
  update public.recipes r
  set
    search = public.compute_recipe_search(r.id, r.title, r.description),
    updated_at = now()
  where r.id = v_recipe_id;
  return coalesce(new, old);
end;
$$;

create trigger recipe_sections_refresh_recipe
  after insert or update or delete on public.recipe_sections
  for each row execute function public.refresh_recipe_from_section();

create or replace function public.touch_parent_recipe()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recipe_id uuid;
begin
  v_recipe_id := case when tg_op = 'DELETE' then old.recipe_id else new.recipe_id end;
  update public.recipes set updated_at = now() where id = v_recipe_id;
  return coalesce(new, old);
end;
$$;

create trigger recipe_tags_touch_recipe
  after insert or update or delete on public.recipe_tags
  for each row execute function public.touch_parent_recipe();

create trigger recipe_media_touch_recipe
  after insert or update or delete on public.recipe_media
  for each row execute function public.touch_parent_recipe();

create or replace function public.enforce_recipe_tag_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recipe_owner uuid;
  v_tag_owner uuid;
begin
  select owner_id into v_recipe_owner from public.recipes where id = new.recipe_id;
  select owner_id into v_tag_owner from public.tags where id = new.tag_id;

  if v_recipe_owner is null or v_tag_owner is null or v_recipe_owner is distinct from v_tag_owner then
    raise exception 'Tags can only be attached to recipes by the same owner.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger recipe_tags_check_owner
  before insert or update on public.recipe_tags
  for each row execute function public.enforce_recipe_tag_owner();

create or replace function public.enforce_recipe_update_permissions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is not null and v_uid is distinct from old.owner_id then
    if new.owner_id is distinct from old.owner_id
      or new.diet is distinct from old.diet
      or new.is_private is distinct from old.is_private
      or new.edit_locked is distinct from old.edit_locked
      or new.copied_from_id is distinct from old.copied_from_id
      or new.copied_from_author is distinct from old.copied_from_author
    then
      raise exception 'Only the recipe author can change ownership, diet, privacy, or edit lock.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger recipes_enforce_owner_fields
  before update on public.recipes
  for each row execute function public.enforce_recipe_update_permissions();

create or replace function public.enforce_group_member_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if new.group_id is distinct from old.group_id
      or new.user_id is distinct from old.user_id
      or new.role is distinct from old.role
    then
      raise exception 'Cannot modify group membership identity or role.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger group_members_protect_role
  before update on public.group_members
  for each row execute function public.enforce_group_member_update();

create or replace function public.queue_deleted_media_objects()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.object_key is not null
    and char_length(btrim(old.object_key)) > 0
    and not exists (select 1 from public.recipe_media rm where rm.object_key = old.object_key)
  then
    insert into public.media_delete_queue (object_key) values (old.object_key);
  end if;
  if old.thumb_key is not null
    and char_length(btrim(old.thumb_key)) > 0
    and not exists (select 1 from public.recipe_media rm where rm.thumb_key = old.thumb_key)
  then
    insert into public.media_delete_queue (object_key) values (old.thumb_key);
  end if;
  return old;
end;
$$;

create trigger recipe_media_queue_delete
  after delete on public.recipe_media
  for each row execute function public.queue_deleted_media_objects();

-- ---------------------------------------------------------------------------
-- 4. SECURITY DEFINER Access Helpers (avoids RLS recursion)
-- ---------------------------------------------------------------------------
create or replace function public.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = p_group_id
      and gm.user_id = auth.uid()
  );
$$;

create or replace function public.is_group_owner(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.groups g
    where g.id = p_group_id
      and g.owner_id = auth.uid()
  );
$$;

create or replace function public.recipe_access(r public.recipes)
returns table (group_id uuid, can_edit boolean)
language sql
stable
security definer
set search_path = public
as $$
  select g.id, (au.allow_edit and not r.edit_locked) as can_edit
  from public.groups g
  join public.group_members me
    on me.group_id = g.id and me.user_id = auth.uid()
  join public.group_members au
    on au.group_id = g.id and au.user_id = r.owner_id
  where not r.is_private
    and (g.contributions = 'everyone' or r.owner_id = g.owner_id)
    and (
      g.diet_limit = 'any'
      or (g.diet_limit = 'veg' and r.diet = 'veg')
      or (g.diet_limit = 'veg_egg' and r.diet in ('veg', 'egg'))
    )
    and not exists (
      select 1
      from public.group_hidden_recipes h
      where h.group_id = g.id and h.recipe_id = r.id
    )
    and au.share_mode <> 'none'
    and (
      au.share_mode = 'all'
      or exists (
        select 1
        from public.group_recipe_picks p
        where p.group_id = g.id and p.recipe_id = r.id
      )
      or (
        au.share_mode = 'tags'
        and exists (
          select 1
          from public.recipe_tags rt
          join public.member_share_tags mst on mst.tag_id = rt.tag_id
          where mst.group_id = g.id
            and mst.user_id = r.owner_id
            and rt.recipe_id = r.id
        )
      )
    );
$$;

create or replace function public.can_view_recipe(r public.recipes)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select r.owner_id = auth.uid()
    or exists (select 1 from public.recipe_access(r));
$$;

create or replace function public.can_view_recipe_id(p_recipe_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.recipes r
    where r.id = p_recipe_id
      and public.can_view_recipe(r)
  );
$$;

create or replace function public.can_edit_recipe(r public.recipes)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select r.owner_id = auth.uid()
    or exists (
      select 1
      from public.recipe_access(r) ra
      where ra.can_edit
    );
$$;

create or replace function public.can_edit_recipe_id(p_recipe_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.recipes r
    where r.id = p_recipe_id
      and public.can_edit_recipe(r)
  );
$$;

create or replace function public.can_view_tag(p_tag_id uuid, p_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_owner_id = auth.uid()
    or exists (
      select 1
      from public.recipe_tags rt
      where rt.tag_id = p_tag_id
        and public.can_view_recipe_id(rt.recipe_id)
    );
$$;

revoke all on function public.is_group_member(uuid) from public;
revoke all on function public.is_group_owner(uuid) from public;
revoke all on function public.recipe_access(public.recipes) from public;
revoke all on function public.can_view_recipe(public.recipes) from public;
revoke all on function public.can_view_recipe_id(uuid) from public;
revoke all on function public.can_edit_recipe(public.recipes) from public;
revoke all on function public.can_edit_recipe_id(uuid) from public;
revoke all on function public.can_view_tag(uuid, uuid) from public;

grant execute on function public.is_group_member(uuid) to authenticated, service_role;
grant execute on function public.is_group_owner(uuid) to authenticated, service_role;
grant execute on function public.recipe_access(public.recipes) to authenticated, service_role;
grant execute on function public.can_view_recipe(public.recipes) to authenticated, service_role;
grant execute on function public.can_view_recipe_id(uuid) to authenticated, service_role;
grant execute on function public.can_edit_recipe(public.recipes) to authenticated, service_role;
grant execute on function public.can_edit_recipe_id(uuid) to authenticated, service_role;
grant execute on function public.can_view_tag(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Enable Row Level Security on ALL 15 public tables
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.tags enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_sections enable row level security;
alter table public.recipe_media enable row level security;
alter table public.recipe_revisions enable row level security;
alter table public.recipe_tags enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.member_share_tags enable row level security;
alter table public.group_recipe_picks enable row level security;
alter table public.group_hidden_recipes enable row level security;
alter table public.group_invites enable row level security;
alter table public.push_tokens enable row level security;
alter table public.media_delete_queue enable row level security;

-- profiles
create policy profiles_select_auth on public.profiles
  for select to authenticated using (true);
create policy profiles_insert_self on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy profiles_update_self on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- tags
create policy tags_select_visible on public.tags
  for select to authenticated using (public.can_view_tag(id, owner_id));
create policy tags_insert_own on public.tags
  for insert to authenticated with check (owner_id = auth.uid());
create policy tags_update_own on public.tags
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy tags_delete_own on public.tags
  for delete to authenticated using (owner_id = auth.uid());

-- recipes
create policy recipes_select_visible on public.recipes
  for select to authenticated using (public.can_view_recipe(recipes));
create policy recipes_insert_own on public.recipes
  for insert to authenticated with check (owner_id = auth.uid());
create policy recipes_update_editable on public.recipes
  for update to authenticated
  using (public.can_edit_recipe(recipes))
  with check (public.can_edit_recipe(recipes));
create policy recipes_delete_own on public.recipes
  for delete to authenticated using (owner_id = auth.uid());

-- recipe_sections
create policy recipe_sections_select on public.recipe_sections
  for select to authenticated using (public.can_view_recipe_id(recipe_id));
create policy recipe_sections_insert on public.recipe_sections
  for insert to authenticated with check (public.can_edit_recipe_id(recipe_id));
create policy recipe_sections_update on public.recipe_sections
  for update to authenticated
  using (public.can_edit_recipe_id(recipe_id))
  with check (public.can_edit_recipe_id(recipe_id));
create policy recipe_sections_delete on public.recipe_sections
  for delete to authenticated using (public.can_edit_recipe_id(recipe_id));

-- recipe_media
create policy recipe_media_select on public.recipe_media
  for select to authenticated using (public.can_view_recipe_id(recipe_id));
create policy recipe_media_insert on public.recipe_media
  for insert to authenticated with check (public.can_edit_recipe_id(recipe_id));
create policy recipe_media_update on public.recipe_media
  for update to authenticated
  using (public.can_edit_recipe_id(recipe_id))
  with check (public.can_edit_recipe_id(recipe_id));
create policy recipe_media_delete on public.recipe_media
  for delete to authenticated using (public.can_edit_recipe_id(recipe_id));

-- recipe_tags (owner-only write)
create policy recipe_tags_select on public.recipe_tags
  for select to authenticated using (public.can_view_recipe_id(recipe_id));
create policy recipe_tags_insert_owner on public.recipe_tags
  for insert to authenticated
  with check (
    exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = auth.uid())
    and exists (select 1 from public.tags t where t.id = tag_id and t.owner_id = auth.uid())
  );
create policy recipe_tags_delete_owner on public.recipe_tags
  for delete to authenticated
  using (
    exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = auth.uid())
  );

-- recipe_revisions (read by owner/editors; written only by SECURITY DEFINER RPCs)
create policy recipe_revisions_select on public.recipe_revisions
  for select to authenticated using (public.can_edit_recipe_id(recipe_id));

-- groups
create policy groups_select_member on public.groups
  for select to authenticated
  using (owner_id = auth.uid() or public.is_group_member(id));
create policy groups_insert_owner on public.groups
  for insert to authenticated with check (owner_id = auth.uid());
create policy groups_update_owner on public.groups
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
create policy groups_delete_owner on public.groups
  for delete to authenticated using (owner_id = auth.uid());

-- group_members (joining only via create_group / redeem_invite RPC)
create policy group_members_select on public.group_members
  for select to authenticated using (public.is_group_member(group_id));
create policy group_members_update_self on public.group_members
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy group_members_delete on public.group_members
  for delete to authenticated
  using (
    (user_id = auth.uid() and role <> 'owner')
    or (public.is_group_owner(group_id) and user_id <> auth.uid())
  );

-- member_share_tags
create policy member_share_tags_select on public.member_share_tags
  for select to authenticated using (public.is_group_member(group_id));
create policy member_share_tags_insert_self on public.member_share_tags
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_group_member(group_id));
create policy member_share_tags_delete_self on public.member_share_tags
  for delete to authenticated
  using (user_id = auth.uid() and public.is_group_member(group_id));

-- group_recipe_picks
create policy group_recipe_picks_select on public.group_recipe_picks
  for select to authenticated using (public.is_group_member(group_id));
create policy group_recipe_picks_insert_self on public.group_recipe_picks
  for insert to authenticated
  with check (picked_by = auth.uid() and public.is_group_member(group_id));
create policy group_recipe_picks_delete_self on public.group_recipe_picks
  for delete to authenticated
  using (picked_by = auth.uid() and public.is_group_member(group_id));

-- group_hidden_recipes
create policy group_hidden_recipes_select on public.group_hidden_recipes
  for select to authenticated using (public.is_group_member(group_id));
create policy group_hidden_recipes_insert_owner on public.group_hidden_recipes
  for insert to authenticated with check (public.is_group_owner(group_id));
create policy group_hidden_recipes_delete_owner on public.group_hidden_recipes
  for delete to authenticated using (public.is_group_owner(group_id));

-- group_invites (owner only)
create policy group_invites_select_owner on public.group_invites
  for select to authenticated using (public.is_group_owner(group_id));
create policy group_invites_insert_owner on public.group_invites
  for insert to authenticated
  with check (public.is_group_owner(group_id) and created_by = auth.uid());
create policy group_invites_delete_owner on public.group_invites
  for delete to authenticated using (public.is_group_owner(group_id));

-- push_tokens
create policy push_tokens_select_self on public.push_tokens
  for select to authenticated using (user_id = auth.uid());
create policy push_tokens_insert_self on public.push_tokens
  for insert to authenticated with check (user_id = auth.uid());
create policy push_tokens_update_self on public.push_tokens
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_tokens_delete_self on public.push_tokens
  for delete to authenticated using (user_id = auth.uid());

-- media_delete_queue intentionally has zero policies for anon/authenticated (service_role only).

-- ---------------------------------------------------------------------------
-- 6. Grants
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all privileges on all tables in schema public to service_role;
revoke all on public.media_delete_queue from anon, authenticated;
