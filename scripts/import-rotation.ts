// Loads the Week A / Week B rotation from data-import/raw/schedule-rotation.json (gitignored).
//   npm run import:rotation -- --dry-run   match and write the report only
//   npm run import:rotation                insert (refuses if the rotation already has assignments)
// Run after import:people (it needs data-import/client-codes.json). Prints counts only; names go to data-import/rotation-report.md.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { buildRotation } from "../src/lib/import/rotation";

const dir = join(__dirname, "../data-import");
const read = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8"));
const dryRun = process.argv.includes("--dry-run");

(async () => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    // No names in the database: sheet session names → (client code, session label) via the local map.
    const map: { sessions: Record<string, { code: string; label: string }> } = read("client-codes.json");
    const key = (code: string, label: string) => `${code.toLowerCase()}|${label.toLowerCase()}`;
    const slots = (await db.query("select s.id, s.label, c.display_initials code, s.is_active and c.is_active active from public.client_session_slots s join public.clients c on c.id = s.client_id")).rows
      .map((r) => ({ id: r.id, legacyName: key(r.code, r.label), active: r.active }));
    const exp = read("raw/schedule-rotation.json");
    for (const t of ["A", "B"]) for (const row of exp[t]) { const m = map.sessions[row[0]]; if (m) row[0] = key(m.code, m.label); }
    const staff = (await db.query("select id, display_name, aliases, is_active, schedulable from public.staff")).rows
      .map((r) => ({ id: r.id, displayName: r.display_name, aliases: r.aliases, active: r.is_active, schedulable: r.schedulable }));
    const { rows, issues, skipped } = buildRotation(exp, slots, staff, read("overrides.json"));

    writeFileSync(
      join(dir, "rotation-report.md"),
      [
        "# Rotation import report (CONTAINS NAMES, gitignored)",
        "",
        `Generated ${new Date().toISOString()}. Assignments: ${rows.length} (Week A ${rows.filter((r) => r.template === "A").length}, Week B ${rows.filter((r) => r.template === "B").length}). Skipped: ${skipped.leftStaff} for staff who left or aren't schedulable, ${skipped.inactiveSlot} on inactive sessions.`,
        "",
        ...issues.map((i) => `- ${i.kind === "warning" ? "⚠" : "ℹ"} **${i.subject}**: ${i.message}`),
        "",
      ].join("\n"),
    );
    console.log(`Assignments ${rows.length} · skipped ${skipped.leftStaff + skipped.inactiveSlot} · issues ${issues.length}. Details: data-import/rotation-report.md`);
    if (dryRun) return;

    await db.query("begin");
    if (Number((await db.query("select count(*) n from public.rotation_assignments")).rows[0].n) > 0)
      throw new Error("The rotation already has assignments. This import only loads an empty rotation.");
    const tpl = new Map((await db.query("select id, code from public.rotation_templates")).rows.map((r) => [r.code, r.id]));
    for (const r of rows)
      await db.query("insert into public.rotation_assignments (template_id, slot_id, weekday, staff_id) values ($1,$2,$3,$4)", [tpl.get(r.template), r.slotId, r.weekday, r.staffId]);
    await db.query("commit");
    console.log("Imported.");
  } catch (e) {
    await db.query("rollback").catch(() => {});
    console.error("Rotation import failed and was rolled back:", e instanceof Error ? e.message.split("\n")[0].slice(0, 200) : "unknown error");
    process.exitCode = 1;
  } finally {
    await db.end();
  }
})();
