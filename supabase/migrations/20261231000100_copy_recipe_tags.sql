-- Savor: when saving a private copy of a shared recipe, match existing categories
-- by name (case-insensitive) or import new custom categories into the caller's library.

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
  v_src_tag record;
  v_target_tag_id uuid;
  v_copied_tag_ids uuid[] := '{}';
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

  -- Copy ready media metadata referencing existing keys (objects kept until last reference is deleted)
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

  -- Match each source category by case-insensitive name, or import it into caller's library
  for v_src_tag in
    select t.name, t.color, t.emoji
    from public.recipe_tags rt
    join public.tags t on t.id = rt.tag_id
    where rt.recipe_id = v_src.id
    order by t.name
  loop
    select t.id
      into v_target_tag_id
      from public.tags t
      where t.owner_id = v_uid
        and lower(t.name) = lower(btrim(v_src_tag.name))
      limit 1;

    if v_target_tag_id is null then
      insert into public.tags (owner_id, name, color, emoji, is_default)
      values (v_uid, btrim(v_src_tag.name), v_src_tag.color, v_src_tag.emoji, false)
      on conflict do nothing
      returning id into v_target_tag_id;

      if v_target_tag_id is null then
        select t.id
          into v_target_tag_id
          from public.tags t
          where t.owner_id = v_uid
            and lower(t.name) = lower(btrim(v_src_tag.name))
          limit 1;
      end if;
    end if;

    if v_target_tag_id is not null then
      insert into public.recipe_tags (recipe_id, tag_id)
      values (v_new_id, v_target_tag_id)
      on conflict do nothing;
      v_copied_tag_ids := array_append(v_copied_tag_ids, v_target_tag_id);
    end if;
  end loop;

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
      'tag_ids', to_jsonb(v_copied_tag_ids)
    )
  );

  update public.recipes r
  set search = public.compute_recipe_search(r.id, r.title, r.description)
  where r.id = v_new_id;

  return v_new_id;
end;
$$;
