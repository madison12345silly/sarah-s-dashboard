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
    const c = await db.query(`insert into public.clients (first_name, last_name) values ('Test', 'Client') returning id`);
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

  it("staff see only their own staff row and credentials", async () => {
    await as(db, staffA, async () => {
      const r = await db.query(`select id from public.staff`);
      expect(r.rows.map((x) => x.id)).toEqual([staffIdA]);
      expect(await count(`select count(*) n from public.credentials`)).toBe(1);
      expect(await count(`select count(*) n from public.credentials where staff_id = $1`, [staffIdB])).toBe(0);
    });
  });

  it("staff cannot read any client or session slot", async () => {
    await as(db, staffA, async () => {
      expect(await count(`select count(*) n from public.clients`)).toBe(0);
      expect(await count(`select count(*) n from public.client_session_slots`)).toBe(0);
    });
  });

  it("an unlinked staff login sees no staff at all", async () => {
    await as(db, unlinked, async () => {
      expect(await count(`select count(*) n from public.staff`)).toBe(0);
    });
  });

  it("staff cannot edit their own staff row", async () => {
    await as(db, staffA, async () => {
      const r = await db.query(`update public.staff set max_weekly_hours = 80 where id = $1`, [staffIdA]);
      expect(r.rowCount).toBe(0);
    });
  });

  it("staff cannot raise their own role or relink themselves", async () => {
    await as(db, staffA, async () => {
      const r = await db.query(`update public.profiles set role = 'admin' where user_id = $1`, [staffA]);
      expect(r.rowCount).toBe(0);
      const r2 = await db.query(`update public.profiles set staff_id = $2 where user_id = $1`, [staffA, staffIdB]);
      expect(r2.rowCount).toBe(0);
    });
    const after = await db.query(`select role from public.profiles where user_id = $1`, [staffA]);
    expect(after.rows[0].role).toBe("staff");
  });

  it("schedulers cannot raise their own role either", async () => {
    await as(db, scheduler, async () => {
      const r = await db.query(`update public.profiles set role = 'admin' where user_id = $1`, [scheduler]);
      expect(r.rowCount).toBe(0);
    });
  });

  it("schedulers see all staff and clients but never certification numbers or full birthdates", async () => {
    await as(db, scheduler, async () => {
      expect(await count(`select count(*) n from public.staff`)).toBe(2);
      expect(await count(`select count(*) n from public.clients`)).toBe(1);
      expect(await count(`select count(*) n from public.staff_private`)).toBe(0);
      const r = await db.query(`update public.staff_private set cert_number = 'Y' where staff_id = $1`, [staffIdA]);
      expect(r.rowCount).toBe(0);
    });
  });

  it("schedulers can edit staff and clients but not settings or roles", async () => {
    await as(db, scheduler, async () => {
      expect((await db.query(`update public.clients set notes = 'n' where id = $1`, [clientId])).rowCount).toBe(1);
      expect((await db.query(`update public.staff set notes = 'n' where id = $1`, [staffIdA])).rowCount).toBe(1);
      expect((await db.query(`update public.settings set attendance_goal = 0.5`)).rowCount).toBe(0);
      expect((await db.query(`update public.profiles set role = 'scheduler' where user_id = $1`, [staffA])).rowCount).toBe(0);
    });
  });

  it("admins can read certification numbers and manage roles", async () => {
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

  it("only admins read the audit log", async () => {
    await as(db, scheduler, async () => {
      expect(await count(`select count(*) n from public.audit_log`)).toBe(0);
    });
    await as(db, admin, async () => {
      expect(await count(`select count(*) n from public.audit_log`)).toBeGreaterThan(0);
    });
  });

  it("every public table has RLS on", async () => {
    const r = await db.query(`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`);
    expect(r.rows).toEqual([]);
  });

  it("formats client names per the display setting", async () => {
    const r = await db.query(`select public.format_client_name('Avery','Lane','full') a,
      public.format_client_name('Avery','Lane','first_last_initial') b, public.format_client_name('Avery','Lane','initials') c,
      public.format_client_name('Avery',null,'first_last_initial') d`);
    expect(r.rows[0]).toEqual({ a: "Avery Lane", b: "Avery L.", c: "AL", d: "Avery" });
  });
});
