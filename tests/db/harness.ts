// Builds a throwaway database from supabase/migrations and runs queries as a given app user.
// Needs TEST_DATABASE_URL (a superuser connection to a Postgres that has the Supabase roles,
// e.g. `supabase start` or scripts/local-stack). Tests skip when it is not set.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";

export const adminUrl = process.env.TEST_DATABASE_URL;

const AUTH_STUB = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(coalesce(current_setting('request.jwt.claim.sub', true),
         (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

export async function createTestDb(): Promise<pg.Client> {
  const name = `clinic_test_${process.pid}_${Date.now()}`;
  const root = new pg.Client({ connectionString: adminUrl });
  await root.connect();
  await root.query(`create database ${name}`);
  await root.end();
  const url = new URL(adminUrl!);
  url.pathname = `/${name}`;
  const db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  (db as unknown as { __name: string }).__name = name;
  await db.query(AUTH_STUB);
  const dir = join(__dirname, "../../supabase/migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.query(readFileSync(join(dir, f), "utf8"));
  }
  return db;
}

export async function dropTestDb(db: pg.Client) {
  const name = (db as unknown as { __name: string }).__name;
  await db.end();
  const root = new pg.Client({ connectionString: adminUrl });
  await root.connect();
  await root.query(`drop database if exists ${name} with (force)`);
  await root.end();
}

export async function makeUser(db: pg.Client, role: "admin" | "scheduler" | "staff", staffId?: string) {
  const id = randomUUID();
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@test.local`]);
  await db.query("update public.profiles set role = $2, staff_id = $3 where user_id = $1", [id, role, staffId ?? null]);
  return id;
}

/** Runs fn inside a rolled-back transaction as the given user (or anon when uid is null). */
export async function as<T>(db: pg.Client, uid: string | null, fn: () => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    if (uid) {
      await db.query("set local role authenticated");
      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role: "authenticated" })]);
    } else {
      await db.query("set local role anon");
    }
    return await fn();
  } finally {
    await db.query("rollback");
  }
}
