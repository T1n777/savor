-- Savor: add optional emoji column to categories (tags) and seed default emojis.

alter table public.tags
  add column if not exists emoji text null;

update public.tags
set emoji = case lower(btrim(name))
  when 'curry'   then '🍛'
  when 'chutney' then '🥣'
  when 'palya'   then '🥘'
  when 'gravy'   then '🍲'
  when 'dry'     then '🧆'
  when 'sweet'   then '🍮'
  else emoji
end
where emoji is null;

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

  insert into public.tags (owner_id, name, color, emoji, is_default)
  values
    (new.id, 'Curry',   '#C85A32', '🍛', true),
    (new.id, 'Chutney', '#4D7C0F', '🥣', true),
    (new.id, 'Palya',   '#15803D', '🥘', true),
    (new.id, 'Gravy',   '#B45309', '🍲', true),
    (new.id, 'Dry',     '#9A3412', '🧆', true),
    (new.id, 'Sweet',   '#BE185D', '🍮', true)
  on conflict do nothing;

  return new;
end;
$$;
