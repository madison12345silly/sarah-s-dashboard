import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { adminUrl, as, createTestDb, dropTestDb, makeUser } from "./harness";

const d = adminUrl ? describe : describe.skip;

// Made-up people only.
d("start_week and the schedule tables", () => {
  let db: pg.Client;
  let admin: string, rbt: string;
  let tA: string, tB: string, rbtActive: string, rbtLeft: string;
  let slotMain: string, slotPm: string, slotEnded: string, slotOff: string;

  beforeAll(async () => {
    db = await createTestDb();
    const t = await db.query(`select id, code from public.rotation_templates order by code`);
    [tA, tB] = t.rows.map((r) => r.id);
    const s = await db.query(
      `insert into public.staff (display_name, first_name, schedulable, schedule_role) values
        ('Robin', 'Robin', true, 'RBT'), ('Gone', 'Gone', true, 'RBT') returning id`,
    );
    [rbtActive, rbtLeft] = s.rows.map((r) => r.id);
    await db.query(`update public.staff set is_active = false where id = $1`, [rbtLeft]);

    const c = await db.query(
      `insert into public.clients (first_name, last_name, location, service_end) values
        ('Pat', 'Doe', 'clinic', null), ('Lee', 'Roe', 'home', '2027-01-06'), ('Ash', 'Moe', 'clinic', null) returning id`,
    );
    const [pat, lee, ash] = c.rows.map((r) => r.id);
    const sl = await db.query(
      `insert into public.client_session_slots (client_id, label, default_start, default_end, weekdays, is_active) values
        ($1, '',   '08:00', '12:00', '{1,2,3,4,5}', true),
        ($1, 'PM', '15:00', '17:00', '{1,3,5}',     true),
        ($2, '',   '14:00', '17:00', '{1,2,3,4,5}', true),
        ($3, '',   '08:00', '12:00', '{1,2,3,4,5}', false) returning id`,
      [pat, lee, ash],
    );
    [slotMain, slotPm, slotEnded, slotOff] = sl.rows.map((r) => r.id);
    await db.query(`insert into public.client_slot_overrides (slot_id, weekday, start_time, end_time) values ($1, 2, '09:00', '12:00')`, [slotMain]);
    await db.query(
      `insert into public.rotation_assignments (template_id, slot_id, weekday, staff_id) values
        ($1, $3, 1, $4), ($1, $3, 2, $4), ($1, $3, 3, $5), ($2, $3, 1, $5)`,
      [tA, tB, slotMain, rbtActive, rbtLeft],
    );
    admin = await makeUser(db, "admin");
    rbt = await makeUser(db, "staff", rbtActive);
  }, 60_000);

  afterAll(async () => {
    if (db) await dropTestDb(db);
  });

  it("builds sessions from the template, overrides, service dates and closures", async () => {
    await as(db, admin, async () => {
      // Week of Mon 2027-01-04. Make Fri 2027-01-08 a closure.
      await db.query(`insert into public.clinic_calendar (date, kind, name) values ('2027-01-08', 'closure', 'Test closure')`);
      const { rows } = await db.query(`select public.start_week('2027-01-04', $1) id`, [tA]);
      const s = await db.query(
        `select slot_id, date::text, start_time::text, staff_id, status from public.sessions where week_id = $1 order by slot_id, date`,
        [rows[0].id],
      );
      const bySlot = (id: string) => s.rows.filter((r) => r.slot_id === id);
      expect(bySlot(slotMain)).toHaveLength(5);
      expect(bySlot(slotPm).map((r) => r.date)).toEqual(["2027-01-04", "2027-01-06", "2027-01-08"]);
      // Service ends Wed 01-06: no Thu/Fri sessions.
      expect(bySlot(slotEnded).map((r) => r.date)).toEqual(["2027-01-04", "2027-01-05", "2027-01-06"]);
      expect(bySlot(slotOff)).toHaveLength(0);

      const main = bySlot(slotMain);
      expect(main[0].staff_id).toBe(rbtActive); // Mon from template A
      expect(main[1].start_time).toBe("09:00:00"); // Tue override
      expect(main[2].staff_id).toBeNull(); // Wed: template RBT has left, so missing
      expect(main[4].status).toBe("clinic_closed"); // Fri closure
      expect(main[4].staff_id).toBeNull();
    });
  });

  it("never overwrites an existing week and only accepts Mondays", async () => {
    await as(db, admin, async () => {
      await db.query(`select public.start_week('2027-01-11', $1)`, [tA]);
      await db.query("savepoint s");
      await expect(db.query(`select public.start_week('2027-01-11', $1)`, [tB])).rejects.toThrow(/week_exists/);
      await db.query("rollback to savepoint s");
      await expect(db.query(`select public.start_week('2027-01-12', $1)`, [tA])).rejects.toThrow(/week_not_monday/);
    });
  });

  it("a session can't have both an RBT and a status, or fall outside its week", async () => {
    await as(db, admin, async () => {
      const { rows } = await db.query(`select public.start_week('2027-01-18', $1) id`, [tB]);
      const one = await db.query(`select id from public.sessions where week_id = $1 limit 1`, [rows[0].id]);
      await db.query("savepoint s");
      await expect(
        db.query(`update public.sessions set staff_id = $2, status = 'client_out' where id = $1`, [one.rows[0].id, rbtActive]),
      ).rejects.toThrow(/session_staff_or_status/);
      await db.query("rollback to savepoint s");
      await expect(db.query(`update public.sessions set date = '2027-01-25' where id = $1`, [one.rows[0].id])).rejects.toThrow(/outside its week/);
    });
  });

  it("closed weeks can't be changed", async () => {
    const { rows } = await db.query(`select public.start_week('2027-02-01', $1) id`, [tA]);
    await db.query(`update public.schedule_weeks set status = 'closed' where id = $1`, [rows[0].id]);
    await expect(db.query(`update public.sessions set notes = 'x' where week_id = $1`, [rows[0].id])).rejects.toThrow(/closed/);
    await expect(db.query(`delete from public.schedule_weeks where id = $1`, [rows[0].id])).rejects.toThrow(/closed/);
  });

  it("an RBT login can't read, start or change any week", async () => {
    await as(db, rbt, async () => {
      expect(Number((await db.query(`select count(*) n from public.sessions`)).rows[0].n)).toBe(0);
      expect(Number((await db.query(`select count(*) n from public.rotation_assignments`)).rows[0].n)).toBe(0);
      await expect(db.query(`select public.start_week('2027-03-01', $1)`, [tA])).rejects.toThrow(/row-level security/);
    });
  });
});
