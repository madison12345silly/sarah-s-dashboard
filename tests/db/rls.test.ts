import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { adminUrl, as, createTestDb, dropTestDb, makeUser } from "./harness";

const d = adminUrl ? describe : describe.skip;

d("row level security", () => {
  let db: pg.Client;
  let admin: string, scheduler: string, staffA: string, unlinked: string;
  let staffIdA: string, staffIdB: string, clientId: string;

  beforeAll(async () => {
    db = await createTestDb();
    const s = await db.query(
      `insert into public.staff (display_name, first_name) values ('Alpha', 'Alpha'), ('Bravo', 'Bravo') returning id`,
    );
    [staffIdA, staffIdB] = s.rows.map((r) => r.id);
    await db.query(`insert into public.staff_private (staff_id, cert_number) values ($1, 'X-1'), ($2, 'X-2')`, [staffIdA, staffIdB]);
    await db.query(`insert into public.credentials (staff_id, type, expires_on) values ($1, 'RBT', '2027-01-01'), ($2, 'RBT', '2027-01-01')`, [staffIdA, staffIdB]);
    const c = await db.query(`insert into public.clients (display_initials) values ('TeCl') returning id`);
    clientId = c.rows[0].id;
    await db.query(`insert into public.client_session_slots (client_id, default_start, default_end) values ($1, '08:00', '12:00')`, [clientId]);
    admin = await makeUser(db, "admin");
    scheduler = await makeUser(db, "scheduler");
    staffA = await makeUser(db, "staff", staffIdA);
    unlinked = await makeUser(db, "staff");
  }, 60_000);

  afterAll(async () => {
    if (db) await dropTestDb(db);
  });

  const count = (sql: string, params: unknown[] = []) => db.query(sql, params).then((r) => Number(r.rows[0].n));

  it("new auth users start as staff", async () => {
    const r = await db.query(`select role from public.profiles where user_id = $1`, [unlinked]);
    expect(r.rows[0].role).toBe("staff");
  });

  it("anon can read nothing", async () => {
    await as(db, null, async () => {
      for (const t of ["staff", "clients", "settings", "attendance_codes", "profiles"]) {
        await db.query("savepoint s");
        await expect(db.query(`select * from public.${t}`)).rejects.toThrow(/permission denied/);
        await db.query("rollback to savepoint s");
      }
    });
  });

  // The dashboard is admin-only (owner decision 2026-12-11): every other login sees and changes nothing.
  const tables = () =>
    db.query(`select tablename from pg_tables where schemaname = 'public' order by 1`).then((r) => r.rows.map((x) => x.tablename as string));

  it.each([
    ["an RBT linked to a staff record", () => staffA],
    ["a scheduler", () => scheduler],
    ["an unlinked staff login", () => unlinked],
  ])("%s reads nothing in any table, not even their own profile", async (_, who) => {
    const list = await tables();
    await as(db, who(), async () => {
      for (const t of list) expect(await count(`select count(*) n from public.${t}`), t).toBe(0);
      expect((await db.query(`select public.is_admin() a`)).rows[0].a).toBe(false);
    });
  });

  it.each([
    ["an RBT", () => staffA],
    ["a scheduler", () => scheduler],
  ])("%s changes nothing", async (_, who) => {
    await as(db, who(), async () => {
      const uid = who();
      expect((await db.query(`update public.staff set max_weekly_hours = 80 where id = $1`, [staffIdA])).rowCount).toBe(0);
      expect((await db.query(`update public.clients set notes = 'n' where id = $1`, [clientId])).rowCount).toBe(0);
      expect((await db.query(`update public.settings set attendance_goal = 0.5`)).rowCount).toBe(0);
      expect((await db.query(`update public.profiles set role = 'admin' where user_id = $1`, [uid])).rowCount).toBe(0);
      expect((await db.query(`delete from public.staff`)).rowCount).toBe(0);
      await db.query("savepoint s");
      await expect(db.query(`insert into public.clients (display_initials) values ('SnKy')`)).rejects.toThrow(/row-level security/);
      await db.query("rollback to savepoint s");
    });
    const after = await db.query(`select role from public.profiles where user_id = $1`, [who()]);
    expect(after.rows[0].role).not.toBe("admin");
  });

  it("every public table has the admin-only policy", async () => {
    const r = await db.query(`select t.tablename from pg_tables t where t.schemaname = 'public'
      and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename
                      and p.policyname = 'admin_only' and p.permissive = 'RESTRICTIVE')`);
    expect(r.rows).toEqual([]);
  });

  it("admins can read certification numbers, manage access and change settings", async () => {
    await as(db, admin, async () => {
      expect(await count(`select count(*) n from public.staff_private`)).toBe(2);
      expect((await db.query(`update public.profiles set role = 'scheduler' where user_id = $1`, [staffA])).rowCount).toBe(1);
      expect((await db.query(`update public.settings set attendance_goal = 0.85`)).rowCount).toBe(1);
    });
  });

  it("the last admin cannot be demoted", async () => {
    await as(db, admin, async () => {
      await expect(db.query(`update public.profiles set role = 'staff' where user_id = $1`, [admin])).rejects.toThrow(/At least one admin/);
    });
  });

  it("the audit log records field names, never values", async () => {
    await db.query(`update public.clients set notes = 'secret-note-value' where id = $1`, [clientId]);
    const r = await db.query(`select fields, row_to_json(a)::text j from public.audit_log a where table_name = 'clients' and action = 'update'`);
    expect(r.rows.at(-1).fields).toEqual(["notes"]);
    expect(r.rows.map((x) => x.j).join()).not.toContain("secret-note-value");
  });

  it("admins read the audit log", async () => {
    await as(db, admin, async () => {
      expect(await count(`select count(*) n from public.audit_log`)).toBeGreaterThan(0);
    });
  });

  it("every public table has RLS on", async () => {
    const r = await db.query(`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`);
    expect(r.rows).toEqual([]);
  });

  it("stores clients by code only: names can't be saved and codes are unique", async () => {
    await db.query("begin");
    await db.query("savepoint s");
    await expect(db.query(`insert into public.clients (display_initials, first_name) values ('AvLa', 'Avery')`)).rejects.toThrow(/clients_no_names/);
    await db.query("rollback to savepoint s");
    await expect(db.query(`insert into public.clients (display_initials, is_active) values ('tecl', false)`)).rejects.toThrow(/duplicate key/);
    await db.query("rollback to savepoint s");
    await expect(db.query(`insert into public.clients (location) values ('clinic')`)).rejects.toThrow(/display_initials/);
    await db.query("rollback to savepoint s");
    await expect(db.query(`update public.client_session_slots set legacy_name = 'Avery PM'`)).rejects.toThrow(/slots_no_sheet_names/);
    await db.query("rollback");
  });

  it("generates the clinic's code format in SQL", async () => {
    const r = await db.query(`select public.initials_code('Ja''Nae', 'O''Neil') a, public.initials_code('avery', null) b`);
    expect(r.rows[0]).toEqual({ a: "JaOn", b: "Av" });
  });
});
