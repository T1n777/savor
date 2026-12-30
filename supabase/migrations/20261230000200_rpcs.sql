-- Family Recipes: transactional RPCs for recipes, revisions, copies, groups, invites, sync & account deletion.

-- ---------------------------------------------------------------------------
-- 1. save_recipe (transactional create/update + optimistic lock + revision)
-- ---------------------------------------------------------------------------
create or replace function public.save_recipe(
  p_payload jsonb,
  p_expected_version integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_existing public.recipes;
  v_is_update boolean := false;
  v_is_owner boolean := true;
  v_title text;
  v_description text;
  v_diet public.diet;
  v_servings integer;
  v_prep_minutes integer;
  v_cook_minutes integer;
  v_is_private boolean;
  v_edit_locked boolean;
  v_sections jsonb;
  v_section jsonb;
  v_pos integer := 0;
  v_tag_ids uuid[];
  v_current_tag_ids uuid[];
  v_bad_tag_count integer;
  v_new_version integer;
  v_updated_at timestamptz;
  v_snapshot jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_payload ? 'id' and nullif(p_payload->>'id', '') is not null then
    v_id := (p_payload->>'id')::uuid;
    select * into v_existing from public.recipes where id = v_id for update;
    if found then
      v_is_update := true;
      v_is_owner := (v_existing.owner_id = v_uid);
    end if;
  else
    v_id := gen_random_uuid();
  end if;

  if not v_is_update then
    v_title := btrim(coalesce(p_payload->>'title', ''));
    if char_length(v_title) = 0 then
      raise exception 'Recipe title is required.' using errcode = '22023';
    end if;

    if not (p_payload ? 'diet') or nullif(p_payload->>'diet', '') is null then
      raise exception 'Diet selection (veg, egg, or non_veg) is required.' using errcode = '22023';
    end if;
    v_diet := (p_payload->>'diet')::public.diet;
    v_description := coalesce(p_payload->>'description', '');
    v_servings := nullif(p_payload->>'servings', '')::integer;
    v_prep_minutes := nullif(p_payload->>'prep_minutes', '')::integer;
    v_cook_minutes := nullif(p_payload->>'cook_minutes', '')::integer;
    v_is_private := coalesce((p_payload->>'is_private')::boolean, false);
    v_edit_locked := coalesce((p_payload->>'edit_locked')::boolean, false);
    v_new_version := 1;

    insert into public.recipes (
      id, owner_id, title, description, diet,
      servings, prep_minutes, cook_minutes,
      is_private, edit_locked, version, last_edited_by
    )
    values (
      v_id, v_uid, v_title, v_description, v_diet,
      v_servings, v_prep_minutes, v_cook_minutes,
      v_is_private, v_edit_locked, v_new_version, v_uid
    )
    returning updated_at into v_updated_at;

    if p_payload ? 'tag_ids' and jsonb_typeof(p_payload->'tag_ids') = 'array' then
      select coalesce(array_agg(distinct x::uuid), '{}')
        into v_tag_ids
        from jsonb_array_elements_text(p_payload->'tag_ids') as x
        where nullif(x, '') is not null;

      select count(*) into v_bad_tag_count
        from unnest(v_tag_ids) tid
        where not exists (
          select 1 from public.tags t where t.id = tid and t.owner_id = v_uid
        );
      if v_bad_tag_count > 0 then
        raise exception 'Cannot attach tags owned by another user.' using errcode = '42501';
      end if;

      insert into public.recipe_tags (recipe_id, tag_id)
      select v_id, tid from unnest(v_tag_ids) tid
      on conflict do nothing;
    else
      v_tag_ids := '{}';
    end if;
  else
    if not public.can_edit_recipe(v_existing) then
      raise exception 'You do not have permission to edit this recipe.' using errcode = '42501';
    end if;

    if p_expected_version is not null and v_existing.version <> p_expected_version then
      raise exception 'VERSION_CONFLICT'
        using errcode = '40001',
              detail = format('Expected version %s but current version is %s', p_expected_version, v_existing.version);
    end if;

    -- Non-owner collaborative editors cannot alter visibility/ownership fields or tags.
    if not v_is_owner then
      if (p_payload ? 'diet' and (p_payload->>'diet')::public.diet is distinct from v_existing.diet)
        or (p_payload ? 'is_private' and (p_payload->>'is_private')::boolean is distinct from v_existing.is_private)
        or (p_payload ? 'edit_locked' and (p_payload->>'edit_locked')::boolean is distinct from v_existing.edit_locked)
      then
        raise exception 'Only the recipe author can change diet, privacy, or edit lock.'
          using errcode = '42501';
      end if;

      if p_payload ? 'tag_ids' and jsonb_typeof(p_payload->'tag_ids') = 'array' then
        select coalesce(array_agg(distinct x::uuid order by x::uuid), '{}')
          into v_tag_ids
          from jsonb_array_elements_text(p_payload->'tag_ids') as x
          where nullif(x, '') is not null;

        select coalesce(array_agg(rt.tag_id order by rt.tag_id), '{}')
          into v_current_tag_ids
          from public.recipe_tags rt
          where rt.recipe_id = v_id;

        if v_tag_ids is distinct from v_current_tag_ids then
          raise exception 'Only the recipe author can change tags.' using errcode = '42501';
        end if;
      end if;
    end if;

    v_title := case
      when p_payload ? 'title' then btrim(coalesce(p_payload->>'title', ''))
      else v_existing.title
    end;
    if char_length(v_title) = 0 then
      raise exception 'Recipe title is required.' using errcode = '22023';
    end if;

    v_description := case
      when p_payload ? 'description' then coalesce(p_payload->>'description', '')
      else v_existing.description
    end;
    v_diet := case
      when v_is_owner and p_payload ? 'diet' then (p_payload->>'diet')::public.diet
      else v_existing.diet
    end;
    v_servings := case
      when p_payload ? 'servings' then nullif(p_payload->>'servings', '')::integer
      else v_existing.servings
    end;
    v_prep_minutes := case
      when p_payload ? 'prep_minutes' then nullif(p_payload->>'prep_minutes', '')::integer
      else v_existing.prep_minutes
    end;
    v_cook_minutes := case
      when p_payload ? 'cook_minutes' then nullif(p_payload->>'cook_minutes', '')::integer
      else v_existing.cook_minutes
    end;
    v_is_private := case
      when v_is_owner and p_payload ? 'is_private' then coalesce((p_payload->>'is_private')::boolean, v_existing.is_private)
      else v_existing.is_private
    end;
    v_edit_locked := case
      when v_is_owner and p_payload ? 'edit_locked' then coalesce((p_payload->>'edit_locked')::boolean, v_existing.edit_locked)
      else v_existing.edit_locked
    end;

    if v_existing.copied_from_id is not null and not v_is_private then
      raise exception 'Saved copies must remain private.' using errcode = '23514';
    end if;

    v_new_version := v_existing.version + 1;

    update public.recipes
    set
      title = v_title,
      description = v_description,
      diet = v_diet,
      servings = v_servings,
      prep_minutes = v_prep_minutes,
      cook_minutes = v_cook_minutes,
      is_private = v_is_private,
      edit_locked = v_edit_locked,
      version = v_new_version,
      last_edited_by = v_uid,
      updated_at = now()
    where id = v_id
    returning updated_at into v_updated_at;

    if v_is_owner and p_payload ? 'tag_ids' and jsonb_typeof(p_payload->'tag_ids') = 'array' then
      select coalesce(array_agg(distinct x::uuid), '{}')
        into v_tag_ids
        from jsonb_array_elements_text(p_payload->'tag_ids') as x
        where nullif(x, '') is not null;

      select count(*) into v_bad_tag_count
        from unnest(v_tag_ids) tid
        where not exists (
          select 1 from public.tags t where t.id = tid and t.owner_id = v_uid
        );
      if v_bad_tag_count > 0 then
        raise exception 'Cannot attach tags owned by another user.' using errcode = '42501';
      end if;

      delete from public.recipe_tags where recipe_id = v_id;
      insert into public.recipe_tags (recipe_id, tag_id)
      select v_id, tid from unnest(v_tag_ids) tid
      on conflict do nothing;
    else
      select coalesce(array_agg(rt.tag_id order by rt.tag_id), '{}')
        into v_tag_ids
        from public.recipe_tags rt
        where rt.recipe_id = v_id;
    end if;
  end if;

  -- Replace sections if provided in payload
  if p_payload ? 'sections' and jsonb_typeof(p_payload->'sections') = 'array' then
    delete from public.recipe_sections where recipe_id = v_id;
    v_pos := 0;
    for v_section in select value from jsonb_array_elements(p_payload->'sections')
    loop
      insert into public.recipe_sections (id, recipe_id, kind, title, position, items)
      values (
        coalesce(nullif(v_section->>'id', '')::uuid, gen_random_uuid()),
        v_id,
        coalesce(v_section->>'kind', 'text'),
        btrim(coalesce(nullif(v_section->>'title', ''), 'Section')),
        coalesce((v_section->>'position')::integer, v_pos),
        case
          when jsonb_typeof(v_section->'items') = 'array' then v_section->'items'
          else '[]'::jsonb
        end
      );
      v_pos := v_pos + 1;
    end loop;
  end if;

  -- Build authoritative snapshot and write revision row
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'kind', s.kind,
        'title', s.title,
        'position', s.position,
        'items', s.items
      )
      order by s.position, s.created_at
    ),
    '[]'::jsonb
  )
  into v_sections
  from public.recipe_sections s
  where s.recipe_id = v_id;

  select coalesce(array_agg(rt.tag_id order by rt.tag_id), '{}')
    into v_tag_ids
    from public.recipe_tags rt
    where rt.recipe_id = v_id;

  v_snapshot := jsonb_build_object(
    'title', v_title,
    'description', v_description,
    'diet', v_diet,
    'servings', v_servings,
    'prep_minutes', v_prep_minutes,
    'cook_minutes', v_cook_minutes,
    'sections', v_sections,
    'tag_ids', to_jsonb(v_tag_ids)
  );

  insert into public.recipe_revisions (recipe_id, version, edited_by, snapshot)
  values (v_id, v_new_version, v_uid, v_snapshot);

  -- Refresh updated_at & search once after all child mutations
  update public.recipes r
  set
    search = public.compute_recipe_search(r.id, r.title, r.description),
    updated_at = now()
  where r.id = v_id
  returning updated_at into v_updated_at;

  return jsonb_build_object(
    'id', v_id,
    'version', v_new_version,
    'updated_at', v_updated_at
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. restore_revision (owner only, append-only version history)
-- ---------------------------------------------------------------------------
create or replace function public.restore_revision(p_revision_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_rev public.recipe_revisions;
  v_recipe public.recipes;
  v_snap jsonb;
  v_new_version integer;
  v_updated_at timestamptz;
  v_section jsonb;
  v_pos integer := 0;
  v_tag_ids uuid[];
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select * into v_rev from public.recipe_revisions where id = p_revision_id;
  if not found then
    raise exception 'Revision not found.' using errcode = 'P0002';
  end if;

  select * into v_recipe from public.recipes where id = v_rev.recipe_id for update;
  if not found or v_recipe.owner_id is distinct from v_uid then
    raise exception 'Only the recipe author can restore revisions.' using errcode = '42501';
  end if;

  v_snap := v_rev.snapshot;
  v_new_version := v_recipe.version + 1;

  update public.recipes
  set
    title = coalesce(nullif(btrim(v_snap->>'title'), ''), v_recipe.title),
    description = coalesce(v_snap->>'description', ''),
    diet = coalesce((v_snap->>'diet')::public.diet, v_recipe.diet),
    servings = nullif(v_snap->>'servings', '')::integer,
    prep_minutes = nullif(v_snap->>'prep_minutes', '')::integer,
    cook_minutes = nullif(v_snap->>'cook_minutes', '')::integer,
    version = v_new_version,
    last_edited_by = v_uid,
    updated_at = now()
  where id = v_recipe.id;

  delete from public.recipe_sections where recipe_id = v_recipe.id;
  if v_snap ? 'sections' and jsonb_typeof(v_snap->'sections') = 'array' then
    for v_section in select value from jsonb_array_elements(v_snap->'sections')
    loop
      insert into public.recipe_sections (recipe_id, kind, title, position, items)
      values (
        v_recipe.id,
        coalesce(v_section->>'kind', 'text'),
        btrim(coalesce(nullif(v_section->>'title', ''), 'Section')),
        coalesce((v_section->>'position')::integer, v_pos),
        case
          when jsonb_typeof(v_section->'items') = 'array' then v_section->'items'
          else '[]'::jsonb
        end
      );
      v_pos := v_pos + 1;
    end loop;
  end if;

  if v_snap ? 'tag_ids' and jsonb_typeof(v_snap->'tag_ids') = 'array' then
    select coalesce(array_agg(distinct t.id), '{}')
      into v_tag_ids
      from jsonb_array_elements_text(v_snap->'tag_ids') as x
      join public.tags t on t.id = x::uuid and t.owner_id = v_uid;

    delete from public.recipe_tags where recipe_id = v_recipe.id;
    insert into public.recipe_tags (recipe_id, tag_id)
    select v_recipe.id, tid from unnest(v_tag_ids) tid
    on conflict do nothing;
  end if;

  insert into public.recipe_revisions (recipe_id, version, edited_by, snapshot)
  values (v_recipe.id, v_new_version, v_uid, v_snap);

  update public.recipes r
  set
    search = public.compute_recipe_search(r.id, r.title, r.description),
    updated_at = now()
  where r.id = v_recipe.id
  returning updated_at into v_updated_at;

  return jsonb_build_object(
    'id', v_recipe.id,
    'version', v_new_version,
    'updated_at', v_updated_at,
    'restored_from_version', v_rev.version
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. copy_recipe (always creates a private copy)
-- ---------------------------------------------------------------------------
create or replace function public.copy_recipe(p_recipe_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_src public.recipes;
  v_author_name text;
  v_new_id uuid := gen_random_uuid();
  v_sections jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select * into v_src from public.recipes where id = p_recipe_id;
  if not found or not public.can_view_recipe(v_src) then
    raise exception 'Recipe not found or not visible.' using errcode = '42501';
  end if;

  select coalesce(nullif(btrim(display_name), ''), 'Family Member')
    into v_author_name
    from public.profiles
    where id = v_src.owner_id;

  insert into public.recipes (
    id, owner_id, title, description, diet,
    servings, prep_minutes, cook_minutes,
    is_private, edit_locked,
    copied_from_id, copied_from_author,
    version, last_edited_by
  )
  values (
    v_new_id, v_uid, v_src.title, v_src.description, v_src.diet,
    v_src.servings, v_src.prep_minutes, v_src.cook_minutes,
    true, true,
    v_src.id, coalesce(v_src.copied_from_author, v_author_name),
    1, v_uid
  );

  insert into public.recipe_sections (recipe_id, kind, title, position, items)
  select v_new_id, s.kind, s.title, s.position, s.items
  from public.recipe_sections s
  where s.recipe_id = v_src.id
  order by s.position, s.created_at;

  -- Copy ready media metadata referencing existing keys (R2 objects copied async by Edge Function when needed)
  insert into public.recipe_media (
    recipe_id, uploaded_by, type, object_key, thumb_key,
    status, width, height, duration_sec, size_bytes, position
  )
  select
    v_new_id, v_uid, m.type, m.object_key, m.thumb_key,
    m.status, m.width, m.height, m.duration_sec, m.size_bytes, m.position
  from public.recipe_media m
  where m.recipe_id = v_src.id and m.status = 'ready'
  order by m.position, m.created_at;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'kind', s.kind,
        'title', s.title,
        'position', s.position,
        'items', s.items
      )
      order by s.position, s.created_at
    ),
    '[]'::jsonb
  )
  into v_sections
  from public.recipe_sections s
  where s.recipe_id = v_new_id;

  insert into public.recipe_revisions (recipe_id, version, edited_by, snapshot)
  values (
    v_new_id,
    1,
    v_uid,
    jsonb_build_object(
      'title', v_src.title,
      'description', v_src.description,
      'diet', v_src.diet,
      'servings', v_src.servings,
      'prep_minutes', v_src.prep_minutes,
      'cook_minutes', v_src.cook_minutes,
      'sections', v_sections,
      'tag_ids', '[]'::jsonb
    )
  );

  return v_new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Groups, Invites & Per-Member Sharing
-- ---------------------------------------------------------------------------
create or replace function public.create_group(
  p_name text,
  p_diet_limit public.diet_limit default 'any',
  p_contributions text default 'everyone'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_group_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if char_length(btrim(coalesce(p_name, ''))) = 0 then
    raise exception 'Group name is required.' using errcode = '22023';
  end if;

  insert into public.groups (owner_id, name, diet_limit, contributions)
  values (v_uid, btrim(p_name), p_diet_limit, p_contributions)
  returning id into v_group_id;

  insert into public.group_members (group_id, user_id, role, share_mode, allow_edit)
  values (v_group_id, v_uid, 'owner', 'all', false);

  return v_group_id;
end;
$$;

create or replace function public.create_invite(
  p_group_id uuid,
  p_expires_days integer default 7,
  p_max_uses integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_attempts integer := 0;
  v_invite_id uuid;
  v_expires_at timestamptz := now() + make_interval(days => greatest(1, coalesce(p_expires_days, 7)));
  i integer;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not public.is_group_owner(p_group_id) then
    raise exception 'Only the group owner can create invites.' using errcode = '42501';
  end if;

  loop
    v_attempts := v_attempts + 1;
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::integer, 1);
    end loop;

    begin
      insert into public.group_invites (group_id, code, created_by, expires_at, max_uses)
      values (p_group_id, v_code, v_uid, v_expires_at, p_max_uses)
      returning id into v_invite_id;
      exit;
    exception when unique_violation then
      if v_attempts >= 10 then
        raise exception 'Failed to generate a unique invite code.' using errcode = '23505';
      end if;
    end;
  end loop;

  return jsonb_build_object(
    'id', v_invite_id,
    'code', v_code,
    'expires_at', v_expires_at,
    'max_uses', p_max_uses
  );
end;
$$;

create or replace function public.preview_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := upper(btrim(coalesce(p_code, '')));
  v_inv public.group_invites;
  v_group public.groups;
  v_owner_name text;
  v_already boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select * into v_inv
  from public.group_invites
  where code = v_norm;

  if not found then
    raise exception 'Invite code not found.' using errcode = 'P0002';
  end if;

  if v_inv.expires_at <= now() then
    raise exception 'This invite code has expired.' using errcode = '22023';
  end if;

  if v_inv.max_uses is not null and v_inv.uses >= v_inv.max_uses then
    raise exception 'This invite code has reached its usage limit.' using errcode = '22023';
  end if;

  select * into v_group from public.groups where id = v_inv.group_id;
  select coalesce(nullif(btrim(display_name), ''), 'Family Member')
    into v_owner_name from public.profiles where id = v_group.owner_id;
  select exists (
    select 1 from public.group_members gm
    where gm.group_id = v_group.id and gm.user_id = v_uid
  ) into v_already;

  return jsonb_build_object(
    'group_id', v_group.id,
    'group_name', v_group.name,
    'owner_name', v_owner_name,
    'diet_limit', v_group.diet_limit,
    'contributions', v_group.contributions,
    'already_member', v_already
  );
end;
$$;

create or replace function public.redeem_invite(
  p_code text,
  p_share_mode public.share_mode default 'manual',
  p_tag_ids uuid[] default '{}',
  p_allow_edit boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := upper(btrim(coalesce(p_code, '')));
  v_inv public.group_invites;
  v_existing public.group_members;
  v_bad_tag_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select * into v_inv
  from public.group_invites
  where code = v_norm
  for update;

  if not found then
    raise exception 'Invite code not found.' using errcode = 'P0002';
  end if;

  if v_inv.expires_at <= now() then
    raise exception 'This invite code has expired.' using errcode = '22023';
  end if;

  select * into v_existing
  from public.group_members
  where group_id = v_inv.group_id and user_id = v_uid;

  if not found then
    if v_inv.max_uses is not null and v_inv.uses >= v_inv.max_uses then
      raise exception 'This invite code has reached its usage limit.' using errcode = '22023';
    end if;

    insert into public.group_members (group_id, user_id, role, share_mode, allow_edit)
    values (v_inv.group_id, v_uid, 'member', p_share_mode, coalesce(p_allow_edit, false));

    update public.group_invites set uses = uses + 1 where id = v_inv.id;
  else
    update public.group_members
    set share_mode = p_share_mode,
        allow_edit = coalesce(p_allow_edit, false)
    where group_id = v_inv.group_id and user_id = v_uid;
  end if;

  delete from public.member_share_tags
  where group_id = v_inv.group_id and user_id = v_uid;

  if p_share_mode = 'tags' and p_tag_ids is not null and array_length(p_tag_ids, 1) > 0 then
    select count(*) into v_bad_tag_count
    from unnest(p_tag_ids) tid
    where not exists (
      select 1 from public.tags t where t.id = tid and t.owner_id = v_uid
    );
    if v_bad_tag_count > 0 then
      raise exception 'Cannot use tags owned by another user in your share rule.' using errcode = '42501';
    end if;

    insert into public.member_share_tags (group_id, user_id, tag_id)
    select v_inv.group_id, v_uid, tid
    from unnest(p_tag_ids) tid
    on conflict do nothing;
  end if;

  return v_inv.group_id;
end;
$$;

create or replace function public.set_member_sharing(
  p_group_id uuid,
  p_share_mode public.share_mode,
  p_tag_ids uuid[] default '{}',
  p_allow_edit boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_bad_tag_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not public.is_group_member(p_group_id) then
    raise exception 'You are not a member of this group.' using errcode = '42501';
  end if;

  update public.group_members
  set share_mode = p_share_mode,
      allow_edit = coalesce(p_allow_edit, false)
  where group_id = p_group_id and user_id = v_uid;

  delete from public.member_share_tags
  where group_id = p_group_id and user_id = v_uid;

  if p_share_mode = 'tags' and p_tag_ids is not null and array_length(p_tag_ids, 1) > 0 then
    select count(*) into v_bad_tag_count
    from unnest(p_tag_ids) tid
    where not exists (
      select 1 from public.tags t where t.id = tid and t.owner_id = v_uid
    );
    if v_bad_tag_count > 0 then
      raise exception 'Cannot use tags owned by another user in your share rule.' using errcode = '42501';
    end if;

    insert into public.member_share_tags (group_id, user_id, tag_id)
    select p_group_id, v_uid, tid
    from unnest(p_tag_ids) tid
    on conflict do nothing;
  end if;
end;
$$;

create or replace function public.count_my_shared_recipes(
  p_group_id uuid,
  p_share_mode public.share_mode default null,
  p_tag_ids uuid[] default null
)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_group public.groups;
  v_member public.group_members;
  v_mode public.share_mode;
  v_tags uuid[];
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select * into v_group from public.groups where id = p_group_id;
  select * into v_member from public.group_members where group_id = p_group_id and user_id = v_uid;
  if not found or v_group.id is null then
    return 0;
  end if;

  v_mode := coalesce(p_share_mode, v_member.share_mode);
  if v_mode = 'none' then
    return 0;
  end if;

  if v_group.contributions = 'owner_only' and v_group.owner_id <> v_uid then
    return 0;
  end if;

  if p_tag_ids is not null then
    v_tags := p_tag_ids;
  else
    select coalesce(array_agg(mst.tag_id), '{}')
      into v_tags
      from public.member_share_tags mst
      where mst.group_id = p_group_id and mst.user_id = v_uid;
  end if;

  select count(*)::integer into v_count
  from public.recipes r
  where r.owner_id = v_uid
    and not r.is_private
    and (
      v_group.diet_limit = 'any'
      or (v_group.diet_limit = 'veg' and r.diet = 'veg')
      or (v_group.diet_limit = 'veg_egg' and r.diet in ('veg', 'egg'))
    )
    and not exists (
      select 1 from public.group_hidden_recipes h
      where h.group_id = p_group_id and h.recipe_id = r.id
    )
    and (
      v_mode = 'all'
      or exists (
        select 1 from public.group_recipe_picks p
        where p.group_id = p_group_id and p.recipe_id = r.id
      )
      or (
        v_mode = 'tags'
        and exists (
          select 1 from public.recipe_tags rt
          where rt.recipe_id = r.id and rt.tag_id = any(v_tags)
        )
      )
    );

  return coalesce(v_count, 0);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Sync & Notifications & Account Deletion
-- ---------------------------------------------------------------------------
create or replace function public.visible_recipe_ids(p_ids uuid[])
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(r.id), '{}'::uuid[])
  from public.recipes r
  where r.id = any(coalesce(p_ids, '{}'::uuid[]))
    and public.can_view_recipe(r);
$$;

create or replace function public.recipe_notification_recipients(p_recipe_id uuid)
returns table (
  user_id uuid,
  token text,
  author_name text,
  recipe_title text
)
language sql
stable
security definer
set search_path = public
as $$
  with target as (
    select r.*, coalesce(nullif(btrim(p.display_name), ''), 'Someone') as author_name
    from public.recipes r
    join public.profiles p on p.id = r.owner_id
    where r.id = p_recipe_id
      and not r.is_private
      and r.copied_from_id is null
  ),
  allowed_users as (
    select distinct me.user_id, t.author_name, t.title as recipe_title
    from target t
    join public.group_members au on au.user_id = t.owner_id
    join public.groups g on g.id = au.group_id
    join public.group_members me on me.group_id = g.id and me.user_id <> t.owner_id
    where (g.contributions = 'everyone' or t.owner_id = g.owner_id)
      and (
        g.diet_limit = 'any'
        or (g.diet_limit = 'veg' and t.diet = 'veg')
        or (g.diet_limit = 'veg_egg' and t.diet in ('veg', 'egg'))
      )
      and not exists (
        select 1 from public.group_hidden_recipes h
        where h.group_id = g.id and h.recipe_id = t.id
      )
      and au.share_mode <> 'none'
      and (
        au.share_mode = 'all'
        or exists (
          select 1 from public.group_recipe_picks p
          where p.group_id = g.id and p.recipe_id = t.id
        )
        or (
          au.share_mode = 'tags'
          and exists (
            select 1 from public.recipe_tags rt
            join public.member_share_tags mst on mst.tag_id = rt.tag_id
            where mst.group_id = g.id
              and mst.user_id = t.owner_id
              and rt.recipe_id = t.id
          )
        )
      )
  )
  select au.user_id, pt.token, au.author_name, au.recipe_title
  from allowed_users au
  join public.push_tokens pt on pt.user_id = au.user_id;
$$;

create or replace function public.list_hidden_group_recipes(p_group_id uuid)
returns table (
  recipe_id uuid,
  title text,
  owner_name text,
  hidden_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    h.recipe_id,
    r.title,
    coalesce(nullif(btrim(p.display_name), ''), 'Family Member') as owner_name,
    h.created_at as hidden_at
  from public.group_hidden_recipes h
  join public.recipes r on r.id = h.recipe_id
  join public.profiles p on p.id = r.owner_id
  where h.group_id = p_group_id
    and public.is_group_owner(p_group_id)
  order by h.created_at desc;
$$;

create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  -- Deleting profiles cascades to recipes -> recipe_media (trigger queues R2 keys for deletion).
  delete from public.profiles where id = v_uid;
  delete from auth.users where id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Function Grants
-- ---------------------------------------------------------------------------
revoke all on function public.save_recipe(jsonb, integer) from public;
revoke all on function public.restore_revision(uuid) from public;
revoke all on function public.copy_recipe(uuid) from public;
revoke all on function public.create_group(text, public.diet_limit, text) from public;
revoke all on function public.create_invite(uuid, integer, integer) from public;
revoke all on function public.preview_invite(text) from public;
revoke all on function public.redeem_invite(text, public.share_mode, uuid[], boolean) from public;
revoke all on function public.set_member_sharing(uuid, public.share_mode, uuid[], boolean) from public;
revoke all on function public.count_my_shared_recipes(uuid, public.share_mode, uuid[]) from public;
revoke all on function public.visible_recipe_ids(uuid[]) from public;
revoke all on function public.list_hidden_group_recipes(uuid) from public;
revoke all on function public.recipe_notification_recipients(uuid) from public, anon, authenticated;
revoke all on function public.delete_account() from public;

grant execute on function public.save_recipe(jsonb, integer) to authenticated;
grant execute on function public.restore_revision(uuid) to authenticated;
grant execute on function public.copy_recipe(uuid) to authenticated;
grant execute on function public.create_group(text, public.diet_limit, text) to authenticated;
grant execute on function public.create_invite(uuid, integer, integer) to authenticated;
grant execute on function public.preview_invite(text) to authenticated;
grant execute on function public.redeem_invite(text, public.share_mode, uuid[], boolean) to authenticated;
grant execute on function public.set_member_sharing(uuid, public.share_mode, uuid[], boolean) to authenticated;
grant execute on function public.count_my_shared_recipes(uuid, public.share_mode, uuid[]) to authenticated;
grant execute on function public.visible_recipe_ids(uuid[]) to authenticated;
grant execute on function public.list_hidden_group_recipes(uuid) to authenticated;
grant execute on function public.recipe_notification_recipients(uuid) to service_role;
grant execute on function public.delete_account() to authenticated;
