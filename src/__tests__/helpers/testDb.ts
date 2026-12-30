import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const MIGRATIONS_DIR = path.resolve(__dirname, '../../../supabase/migrations');

export interface TestUser {
  id: string;
  email: string;
  name: string;
}

const AUTH_BOOTSTRAP_SQL = `
  create schema if not exists auth;

  create table if not exists auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    raw_user_meta_data jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  );

  do $$
  begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon nologin noinherit;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated nologin noinherit;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then
      create role service_role nologin noinherit bypassrls;
    end if;
  end $$;

  create or replace function auth.uid()
  returns uuid
  language sql
  stable
  as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;

  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant select, delete on auth.users to service_role;
`;

export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(AUTH_BOOTSTRAP_SQL);

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    await db.exec(sql);
  }

  return db;
}

export async function createUser(
  db: PGlite,
  id: string,
  email: string,
  name: string,
): Promise<TestUser> {
  await db.query(
    `insert into auth.users (id, email, raw_user_meta_data)
     values ($1, $2, jsonb_build_object('full_name', $3::text))`,
    [id, email, name],
  );
  return { id, email, name };
}

export async function asUser<T>(
  db: PGlite,
  userId: string,
  fn: (exec: PGlite) => Promise<T>,
): Promise<T> {
  await db.exec('begin');
  try {
    await db.exec('set local role authenticated');
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    const result = await fn(db);
    await db.exec('commit');
    return result;
  } catch (err) {
    await db.exec('rollback');
    throw err;
  }
}

export async function asServiceRole<T>(
  db: PGlite,
  fn: (exec: PGlite) => Promise<T>,
): Promise<T> {
  await db.exec('begin');
  try {
    await db.exec('set local role service_role');
    await db.query(`select set_config('request.jwt.claim.sub', '', true)`);
    const result = await fn(db);
    await db.exec('commit');
    return result;
  } catch (err) {
    await db.exec('rollback');
    throw err;
  }
}

export async function getTagId(
  db: PGlite,
  ownerId: string,
  name: string,
): Promise<string> {
  const res = await db.query<{ id: string }>(
    `select id from public.tags where owner_id = $1 and lower(name) = lower($2)`,
    [ownerId, name],
  );
  if (!res.rows[0]) {
    throw new Error(`Tag "${name}" not found for owner ${ownerId}`);
  }
  return res.rows[0].id;
}
