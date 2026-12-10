// One-off: give every client without a code the clinic's short code (KaLo), unique across all clients,
// and write data-import/client-codes.json (gitignored): the sheet names → code map that future imports
// use once names are removed from the database. Codes already set are kept. Prints counts only.
//   npx tsx --env-file=.env.local scripts/backfill-initials.ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { assignInitials } from "../src/lib/format";

const mapFile = join(__dirname, "../data-import/client-codes.json");

async function main() {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query("begin");
    await db.query("lock table public.clients in share row exclusive mode");
    const { rows } = await db.query(
      `select c.id, c.first_name, c.last_name, c.aliases, c.display_initials, c.is_active,
              coalesce(json_agg(json_build_object('legacy', s.legacy_name, 'label', s.label)) filter (where s.id is not null), '[]') slots
       from public.clients c left join public.client_session_slots s on s.client_id = c.id
       group by c.id`,
    );
    const taken = rows.filter((r) => r.display_initials).map((r) => r.display_initials as string);
    // Active clients first, so they keep the short codes if an inactive client would clash.
    const need = rows.filter((r) => !r.display_initials && r.first_name);
    const active = assignInitials(need.filter((r) => r.is_active).map((r) => ({ id: r.id, first: r.first_name, last: r.last_name })), taken);
    const inactive = assignInitials(need.filter((r) => !r.is_active).map((r) => ({ id: r.id, first: r.first_name, last: r.last_name })), [...taken, ...active.values()]);
    const codes = new Map([...active, ...inactive]);
    for (const [id, code] of codes) await db.query("update public.clients set display_initials = $2 where id = $1", [id, code]);

    // Names → code, merged with any earlier map (names may already be gone from the database).
    const map: { names: Record<string, string>; sessions: Record<string, { code: string; label: string }> } = existsSync(mapFile)
      ? JSON.parse(readFileSync(mapFile, "utf8"))
      : { names: {}, sessions: {} };
    for (const r of rows) {
      const code = codes.get(r.id) ?? r.display_initials;
      if (!code || !r.first_name) continue;
      for (const n of [[r.first_name, r.last_name].filter(Boolean).join(" "), ...(r.aliases ?? [])]) map.names[n] = code;
      for (const s of r.slots) if (s.legacy) map.sessions[s.legacy] = { code, label: s.label };
    }
    writeFileSync(mapFile, JSON.stringify(map, null, 2) + "\n");
    await db.query("commit");
    console.log(`Codes set: ${codes.size}. Already had one: ${taken.length}. Map: ${Object.keys(map.names).length} names, ${Object.keys(map.sessions).length} sessions (data-import/client-codes.json).`);
  } catch (e) {
    await db.query("rollback");
    console.error("Backfill failed; nothing was changed.", (e as { code?: string }).code ?? "");
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}
main();
