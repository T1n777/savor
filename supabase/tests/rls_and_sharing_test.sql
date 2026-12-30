-- pgTAP test suite matching docs/PLAN.md section 10 (run via `supabase test db` in CI).
begin;
select plan(13);

-- Test 13: Every public table has RLS enabled.
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and rowsecurity = false),
  0,
  'All public tables have Row Level Security enabled'
);

-- Fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'mom@example.com', '{"full_name":"Mom"}'::jsonb),
  ('22222222-2222-2222-2222-222222222222', 'dad@example.com', '{"full_name":"Dad"}'::jsonb),
  ('33333333-3333-3333-3333-333333333333', 'vegfriend@example.com', '{"full_name":"Veg Friend"}'::jsonb),
  ('44444444-4444-4444-4444-444444444444', 'stranger@example.com', '{"full_name":"Stranger"}'::jsonb);

-- Mom creates recipes & groups
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select is(
  (select count(*)::int from public.tags where owner_id = auth.uid()),
  6,
  'New users receive 6 default tags (Curry, Chutney, Palya, Gravy, Dry, Sweet)'
);

-- Create Family (any) and Veg Friends (veg)
select set_config('app.family_id', public.create_group('Family', 'any', 'everyone')::text, true);
select set_config('app.veg_id', public.create_group('Veg Friends', 'veg', 'owner_only')::text, true);

-- Create recipes
select set_config('app.r_veg', (public.save_recipe(jsonb_build_object(
  'title', 'Sambar', 'diet', 'veg',
  'tag_ids', jsonb_build_array((select id from public.tags where owner_id = auth.uid() and name = 'Curry'))
))->>'id'), true);

select set_config('app.r_egg', (public.save_recipe(jsonb_build_object(
  'title', 'Egg Roast', 'diet', 'egg'
))->>'id'), true);

select set_config('app.r_nonveg', (public.save_recipe(jsonb_build_object(
  'title', 'Chicken Sukka', 'diet', 'non_veg'
))->>'id'), true);

select set_config('app.r_private', (public.save_recipe(jsonb_build_object(
  'title', 'Secret Masala', 'diet', 'veg', 'is_private', true
))->>'id'), true);

-- Invites
select set_config('app.fam_code', (public.create_invite(current_setting('app.family_id')::uuid)->>'code'), true);
select set_config('app.veg_code', (public.create_invite(current_setting('app.veg_id')::uuid)->>'code'), true);

-- Dad joins Family
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select public.redeem_invite(current_setting('app.fam_code'), 'manual', '{}', false);

select is(
  (select count(*)::int from public.recipes where owner_id = '11111111-1111-1111-1111-111111111111'),
  3,
  'Family member sees all non-private recipes of Mom'
);

-- Test 6: Private recipe is never visible
select is(
  (select count(*)::int from public.recipes where id = current_setting('app.r_private')::uuid),
  0,
  'Private recipes are invisible to members'
);

-- Copy stays private
select set_config('app.copy_id', public.copy_recipe(current_setting('app.r_veg')::uuid)::text, true);
select throws_ok(
  $$update public.recipes set is_private = false where id = current_setting('app.copy_id')::uuid$$,
  '23514',
  null,
  'Un-privating a saved copy is blocked by DB constraint'
);

-- Veg Friend joins Veg Friends
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
select public.redeem_invite(current_setting('app.veg_code'), 'all', '{}', false);

select is(
  (select count(*)::int from public.recipes where id in (current_setting('app.r_egg')::uuid, current_setting('app.r_nonveg')::uuid)),
  0,
  'Veg group member never sees egg or non_veg recipes'
);

select is(
  (select count(*)::int from public.recipes where id = current_setting('app.r_veg')::uuid),
  1,
  'Veg group member sees veg recipe'
);

-- Test 7: owner_only blocks Veg Friend recipe from Family/Veg group
select set_config('app.vf_recipe', (public.save_recipe(jsonb_build_object(
  'title', 'Friend Chutney', 'diet', 'veg'
))->>'id'), true);

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select is(
  (select count(*)::int from public.recipes where id = current_setting('app.vf_recipe')::uuid),
  0,
  'owner_only group prevents member recipes from sharing into group'
);

-- Test 3: Changing diet hides/shows recipe dynamically
select public.save_recipe(jsonb_build_object('id', current_setting('app.r_veg'), 'diet', 'non_veg'), 1);
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
select is(
  (select count(*)::int from public.recipes where id = current_setting('app.r_veg')::uuid),
  0,
  'Changing recipe diet to non_veg hides it from Veg group immediately'
);

-- Test 9 & 10: Read-only member cannot edit; stale version fails
select throws_ok(
  $$select public.save_recipe(jsonb_build_object('id', current_setting('app.r_veg'), 'title', 'Hacked'))$$,
  '42501',
  null,
  'Read-only member cannot edit Mom recipe'
);

select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select throws_ok(
  $$select public.save_recipe(jsonb_build_object('id', current_setting('app.r_veg'), 'title', 'Stale'), 1)$$,
  '40001',
  'VERSION_CONFLICT',
  'Stale expected_version is rejected with VERSION_CONFLICT'
);

-- Test 11: Stranger cannot see recipes
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', true);
select is(
  (select count(*)::int from public.recipes),
  0,
  'Non-member sees zero shared recipes'
);

-- Test 12: Cannot join with invalid invite
select throws_ok(
  $$select public.redeem_invite('BADCOD', 'all', '{}', false)$$,
  'P0002',
  null,
  'Invalid invite code is rejected'
);

select * from finish();
rollback;
