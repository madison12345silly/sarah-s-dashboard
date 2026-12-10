import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { adminUrl, as, createTestDb, dropTestDb, makeUser } from "./harness";

const d = adminUrl ? describe : describe.skip;

// Made-up people only. Week of Mon 2027-02-01.
d("time off, adjustments and closures", () => {
  let db: pg.Client;
  let admin: string, rbtLogin: string;
  let robin: string, sam: string, week: string;
  let sMon: string, sTue: string, sWed: string, sThu: string;

  beforeAll(async () => {
    db = await createTestDb();
    const tA = (await db.query(`select id from public.rotation_templates where code = 'A'`)).rows[0].id;
    [robin, sam] = (await db.query(
      `insert into public.staff (display_name, first_name, schedulable, schedule_role) values ('Robin', 'Robin', true, 'RBT'), ('Sam', 'Sam', true, 'RBT') returning id`,
    )).rows.map((r) => r.id);
    const client = (await db.query(`insert into public.clients (display_initials, location) values ('PaDo', 'clinic') returning id`)).rows[0].id;
    const slot = (await db.query(
      `insert into public.client_session_slots (client_id, label, default_start, default_end, weekdays, is_active) values ($1, '', '08:00', '12:00', '{1,2,3,4,5}', true) returning id`,
      [client],
    )).rows[0].id;
    await db.query(`insert into public.rotation_assignments (template_id, slot_id, weekday, staff_id) select $1, $2, g, $3 from generate_series(1, 5) g`, [tA, slot, robin]);
    admin = await makeUser(db, "admin");
    rbtLogin = await makeUser(db, "staff", robin);
    // Committed setup: a started week.
    week = (await db.query(`select public.start_week('2027-02-01', $1) id`, [tA])).rows[0].id;
    const s = (await db.query(`select id from public.sessions where week_id = $1 order by date`, [week])).rows.map((r) => r.id);
    [sMon, sTue, sWed, sThu] = s;
  }, 60_000);

  afterAll(async () => {
    if (db) await dropTestDb(db);
  });

  const session = async (id: string) =>
    (await db.query(`select start_time::text st, end_time::text et, staff_id, status from public.sessions where id = $1`, [id])).rows[0];
  const code = async (set: string, c: string) => (await db.query(`select id from public.attendance_codes where code_set = $1 and code = $2`, [set, c])).rows[0].id;

  it("records staff time off with staff codes only, and lists blocking codes as out", async () => {
    await as(db, admin, async () => {
      const a = await code("staff", "A");
      const p = await code("staff", "P");
      await db.query(`insert into public.staff_attendance (date, staff_id, code_id) values ('2027-02-02', $1, $2)`, [robin, a]);
      await db.query(`insert into public.staff_attendance (date, staff_id, code_id, start_time, end_time) values ('2027-02-03', $1, $2, '13:00', '15:00')`, [robin, a]);
      await db.query(`insert into public.staff_attendance (date, staff_id, code_id) values ('2027-02-02', $1, $2)`, [sam, p]);
      const out = await db.query(`select date::text, start_time::text, code from public.staff_out order by date`);
      expect(out.rows).toEqual([
        { date: "2027-02-02", start_time: null, code: "A" },
        { date: "2027-02-03", start_time: "13:00:00", code: "A" },
      ]); // Present doesn't block
      await db.query("savepoint s");
      await expect(db.query(`insert into public.staff_attendance (date, staff_id, code_id) values ('2027-02-02', $1, $2)`, [robin, a])).rejects.toThrow();
      await db.query("rollback to savepoint s");
      const clientCode = await code("client", "P");
      await expect(db.query(`insert into public.staff_attendance (date, staff_id, code_id) values ('2027-02-04', $1, $2)`, [robin, clientCode])).rejects.toThrow(/not_staff_code/);
    });
  });

  it("applies and undoes a time change and a client-out adjustment", async () => {
    await as(db, admin, async () => {
      const t = (await db.query(`select public.add_adjustment($1, 'time_change', '09:00', '11:00', null, 'late start') id`, [sMon])).rows[0].id;
      expect(await session(sMon)).toMatchObject({ st: "09:00:00", et: "11:00:00", staff_id: robin });
      const o = (await db.query(`select public.add_adjustment($1, 'client_out', null, null, null, null) id`, [sTue])).rows[0].id;
      expect(await session(sTue)).toMatchObject({ staff_id: null, status: "client_out" });
      await db.query("savepoint s");
      await expect(db.query(`select public.add_adjustment($1, 'client_cancelled', null, null, null, null)`, [sTue])).rejects.toThrow(/already_adjusted/);
      await db.query("rollback to savepoint s");
      await db.query(`select public.remove_adjustment($1)`, [t]);
      await db.query(`select public.remove_adjustment($1)`, [o]);
      expect(await session(sMon)).toMatchObject({ st: "08:00:00", et: "12:00:00" });
      expect(await session(sTue)).toMatchObject({ staff_id: robin, status: null });
    });
  });

  it("adds a second session after the first, and refuses overlaps", async () => {
    await as(db, admin, async () => {
      await db.query("savepoint s");
      await expect(db.query(`select public.add_adjustment($1, 'second_session', '11:00', '13:00', null, null)`, [sWed])).rejects.toThrow(/overlaps_first/);
      await db.query("rollback to savepoint s");
      const a = (await db.query(`select public.add_adjustment($1, 'second_session', '13:00', '15:00', $2, null) id`, [sWed, sam])).rows[0].id;
      const second = await db.query(`select staff_id, source, slot_id from public.sessions where week_id = $1 and source = 'adjustment'`, [week]);
      expect(second.rows).toEqual([{ staff_id: sam, source: "adjustment", slot_id: null }]);
      await db.query(`select public.remove_adjustment($1)`, [a]);
      expect((await db.query(`select count(*)::int n from public.sessions where week_id = $1`, [week])).rows[0].n).toBe(5);
    });
  });

  it("a new closure closes that day's open sessions; removing it brings the rotation RBT back", async () => {
    await as(db, admin, async () => {
      await db.query(`insert into public.clinic_calendar (date, kind, name) values ('2027-02-04', 'closure', 'Snow day')`);
      expect(await session(sThu)).toMatchObject({ staff_id: null, status: "clinic_closed" });
      await db.query(`delete from public.clinic_calendar where date = '2027-02-04'`);
      expect(await session(sThu)).toMatchObject({ staff_id: robin, status: null });
    });
  });

  it("closed weeks can't be adjusted, and an RBT login sees nothing", async () => {
    await as(db, admin, async () => {
      await db.query(`update public.schedule_weeks set status = 'closed' where id = $1`, [week]);
      await expect(db.query(`select public.add_adjustment($1, 'client_out', null, null, null, null)`, [sMon])).rejects.toThrow(/closed/);
    });
    await db.query(`insert into public.staff_attendance (date, staff_id, code_id) values ('2027-02-05', $1, $2)`, [robin, await code("staff", "A")]);
    await as(db, rbtLogin, async () => {
      expect((await db.query(`select count(*)::int n from public.staff_attendance`)).rows[0].n).toBe(0);
      expect((await db.query(`select count(*)::int n from public.schedule_adjustments`)).rows[0].n).toBe(0);
      expect((await db.query(`select count(*)::int n from public.staff_out`)).rows[0].n).toBe(0);
    });
  });
});
