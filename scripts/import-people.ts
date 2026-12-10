// Loads staff and clients from the spreadsheet exports in data-import/ (gitignored).
//   npm run import:people -- --dry-run   build and write the report only
//   npm run import:people                 insert into DATABASE_URL (refuses if staff or clients already exist)
// Prints counts only. Names go to data-import/import-report.md, never to the console.
// Client names are never stored: each client gets the clinic's code (KaLo), and the name → code map is
// written to data-import/client-codes.json (gitignored) for later imports.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { buildClients, buildStaff, type Issue, type Overrides } from "../src/lib/import/people";
import { assignInitials } from "../src/lib/format";

const dir = join(__dirname, "../data-import");
const read = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8"));
const dryRun = process.argv.includes("--dry-run");

const today = new Intl.DateTimeFormat("en-CA", { timeZone: process.env.CLINIC_TIMEZONE ?? "America/New_York" }).format(new Date());
const overrides: Overrides = { ...read("overrides.json"), today };
const { staff, issues: staffIssues } = buildStaff(read("raw/schedule-staff.json"), read("raw/employee-tracker-list.json"), overrides);
const { clients, issues: clientIssues } = buildClients(read("raw/schedule-clients.json"), read("raw/client-tracker-list.json"), overrides);

const section = (title: string, list: Issue[]) =>
  [`## ${title} (${list.length})`, "", ...list.map((i) => `- ${i.kind === "warning" ? "⚠" : "ℹ"} **${i.subject}**: ${i.message}`), ""].join("\n");
writeFileSync(
  join(dir, "import-report.md"),
  [
    "# People import report (CONTAINS NAMES, gitignored)",
    "",
    `Generated ${new Date().toISOString()}. Staff: ${staff.length} (${staff.filter((s) => s.is_active).length} active, ${staff.filter((s) => s.schedulable).length} schedulable). Clients: ${clients.length} (${clients.filter((c) => c.is_active).length} active), sessions: ${clients.reduce((n, c) => n + c.slots.length, 0)}.`,
    "",
    section("Staff", staffIssues),
    section("Clients", clientIssues),
  ].join("\n"),
);

console.log(`Staff ${staff.length} · clients ${clients.length} · sessions ${clients.reduce((n, c) => n + c.slots.length, 0)}`);
console.log(`Issues: staff ${staffIssues.length}, clients ${clientIssues.length}. Details: data-import/import-report.md`);
if (dryRun) process.exit(0);

(async () => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query("begin");
    const existing = await db.query("select (select count(*) from public.staff) + (select count(*) from public.clients) n");
    if (Number(existing.rows[0].n) > 0) throw new Error("Staff or clients already exist. This import only loads an empty database.");
    const titles = new Map((await db.query("select id, name from public.job_titles")).rows.map((r) => [r.name, r.id]));

    for (const s of staff) {
      const titleId = s.job_title ? titles.get(s.job_title) ?? null : null;
      const { rows } = await db.query(
        `insert into public.staff (display_name, first_name, last_name, aliases, is_active, hire_date, end_date, end_reason, job_title_id, work_type,
           schedulable, schedule_role, max_weekly_hours, works_weekdays, available_am, available_midday, available_pm, can_home, tricare_certified,
           on_call_eligible, exclude_while_training, availability_mode, birthday_month, birthday_day, notes)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25) returning id`,
        [s.display_name, s.first_name, s.last_name, s.aliases, s.is_active, s.hire_date, s.end_date, s.end_reason, titleId, s.work_type,
         s.schedulable, s.schedule_role, s.max_weekly_hours, s.works_weekdays, s.available_am, s.available_midday, s.available_pm, s.can_home,
         s.tricare_certified, s.on_call_eligible, s.exclude_while_training, s.availability_mode, s.birthday_month, s.birthday_day, s.notes],
      );
      const id = rows[0].id;
      if (s.cert_number) await db.query("insert into public.staff_private (staff_id, cert_number) values ($1, $2)", [id, s.cert_number]);
      for (const c of s.credentials)
        if (c.required || c.expires_on)
          await db.query("insert into public.credentials (staff_id, type, required, expires_on) values ($1,$2,$3,$4)", [id, c.type, c.required, c.expires_on]);
    }

    // Clients are stored by code only (KaLo). Names stay in the local, gitignored name → code map.
    const active = assignInitials(clients.flatMap((c, i) => (c.is_active ? [{ id: String(i), first: c.first_name, last: c.last_name }] : [])));
    const codes = new Map([
      ...active,
      ...assignInitials(clients.flatMap((c, i) => (!c.is_active ? [{ id: String(i), first: c.first_name, last: c.last_name }] : [])), active.values()),
    ]);
    const map = { names: {} as Record<string, string>, sessions: {} as Record<string, { code: string; label: string }> };
    for (const [idx, c] of clients.entries()) {
      const code = codes.get(String(idx))!;
      for (const n of [[c.first_name, c.last_name].filter(Boolean).join(" "), ...c.aliases]) map.names[n] = code;
      for (const sl of c.slots) if (sl.legacy_name) map.sessions[sl.legacy_name] = { code, label: sl.label };
      const { rows } = await db.query(
        `insert into public.clients (display_initials, is_active, location, service_start, service_end, end_reason, weekly_hour_limit, notes)
         values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [code, c.is_active, c.location, c.service_start, c.service_end, c.end_reason, c.weekly_hour_limit, c.notes],
      );
      for (const s of c.slots) {
        const slot = await db.query(
          `insert into public.client_session_slots (client_id, label, default_start, default_end, weekdays, location, is_active, sort)
           values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
          [rows[0].id, s.label, s.default_start, s.default_end, s.weekdays, s.location, s.is_active, s.sort],
        );
        for (const o of s.overrides)
          await db.query("insert into public.client_slot_overrides (slot_id, weekday, start_time, end_time) values ($1,$2,$3,$4)", [slot.rows[0].id, o.weekday, o.start_time, o.end_time]);
      }
    }
    await db.query("commit");
    writeFileSync(join(dir, "client-codes.json"), JSON.stringify(map, null, 2) + "\n");
    console.log("Imported. Client name → code map: data-import/client-codes.json (local only, never commit or upload).");
  } catch (e) {
    await db.query("rollback");
    // Error text from Postgres can echo values; print only the message class.
    console.error("Import failed and was rolled back:", e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "unknown error");
    process.exitCode = 1;
  } finally {
    await db.end();
  }
})();
