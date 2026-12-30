-- Savor: enable Supabase Realtime replication on core tables.
-- Guarded so local PGlite test runs (which have no supabase_realtime publication) skip cleanly.
do $$
declare
  tbl text;
  tables text[] := array[
    'recipes',
    'recipe_sections',
    'recipe_tags',
    'recipe_media',
    'groups',
    'group_members',
    'group_hidden_recipes'
  ];
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array tables loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end $$;
